// Accuracy of extracted values (2026-10-25): what makes a value settled, so a second reading of a paper never reopens what is already proven.
// A value is settled when it is unchanged since its check and either agrees with a quote found verbatim in the full text, or was decided by a
// reviewer (`settled`: kept under a convention, derived, confirmed) with the reason recorded. A later check cannot reopen a settled value on
// its own word: a disagreement is kept beside it as a challenge only when its quote is in the text, and dropped otherwise. Beside that, the
// mechanical checks a model cannot be trusted with: counts against their percentages and denominators, ranges and intervals against their
// estimates, numbers that are not in the paper (derived or misread), values read off a figure. The two readings of a table (text layer and
// page image) are compared cell by cell. Nothing here changes a value: every finding is settled in Extraction or by `lykos verify settle`.

import { parseCountText } from './count-text.mjs';
import { ocrPageOf } from './quotes.mjs';
import { numbersIn } from './numbers.mjs';

const normAlnum = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
// The last paper text folded, kept: an audit asks for each value of a study against the same text (row 80 e, 30 Nov 2026: lykos-check-values
// audit on Sham 64 s, 48 s of it folding one paper's text again for each quote). Only a long text is kept; a short one folds in no time.
let lastText = null, lastHay = '';
const hayOf = text => {
  if (typeof text !== 'string' || text.length < 4096) return normAlnum(text);
  if (text !== lastText) { lastHay = normAlnum(text); lastText = text; }
  return lastHay;
};

/** True when a quote is in the text word for word (case, spacing, punctuation and line breaks aside; "…" or "..." may join pieces). */
export function quoteFound(quote, text, hay = hayOf(text), fold = normAlnum) {
  const q = String(quote || '').trim();
  if (!q) return false;
  const whole = fold(q);
  if (whole && hay.includes(whole)) return true;
  if (!/\.\.\.|…|\[[^\]]*\]/.test(q)) return false;
  const parts = q.split(/\.\.\.|…|\[[^\]]*\]/).map(fold).filter(p => p.length >= 5);
  return parts.some(p => p.length >= 12) && parts.every(p => hay.includes(p));
}

// A dash inside "2–5" or "2 - 5" separates limits. At the start of a number a printed minus may
// be a Unicode minus or an en dash, and the text layer may put a space before its digits.
function printedNumbers(text) {
  return String(text ?? '').normalize('NFKC')
    .replace(/(?<=\d)[–-](?=[−–+-]?(?:\d|\.\d))|(?<=\d)\s+[–-]\s+(?=[−–+-]?(?:\d|\.\d))/gu, ' ')
    .replace(/(?<![\p{L}\d])[−–-]\s*(?=\d|\.\d)/gu, '-')
    .replace(/(\.\d+),(?=[+-]?\d+\.)/g, '$1, ')
    .replace(/(?<!\d)\.(?=\d)/g, '0.');
}

// Ordinary quote location tolerates punctuation. For a direct numeric confirmation the signs in
// the supplied quote must also occur at that location. Delimit both positive and negative digits:
// a quote beginning "2.7" must not match the tail of "−2.7" or "12.7".
const signedQuoteText = text => printedNumbers(text).toLowerCase()
  .replace(/(-?)(\d+(?:[.,·]\d+)*)/g, (_, sign, digits) => `\uE000${sign ? 'm' : 'p'}${digits.replace(/[.,·]/g, '\uE002')}\uE001`)
  .replace(/[^\p{L}\p{N}\uE000-\uE002]+/gu, '');

export function confirmationConflict(value, quote, source, { direct = true } = {}) {
  const cell = printedNumbers(value).replace(/[\[\]]/g, ' ');
  const claims = numbersIn(cell);
  if (!claims.length) return '';
  const actual = numbersIn(printedNumbers(quote).replace(/[\[\]]/g, ' ')).map(n => n.value);
  // A plain printed decimal or tuple of decimal limits must have an actual reading for each
  // component. Compound descriptions, approximate figure readings and calculations have their own checks.
  const decimalsOnly = /\d\.\d/.test(cell) && /^[\d.,()%+\s-]+$/.test(cell);
  for (const n of claims) {
    if (actual.includes(n.value)) continue;
    if (n.value && actual.includes(-n.value)) return `the signed value ${n.text} conflicts with the number in the quote`;
    const places = n.text.match(/[.,](\d+)$/)?.[1].length || 0;
    if (direct && decimalsOnly && !actual.some(x => n.value !== 0 && roundTo(x, places) === n.value))
      return `the quote does not show the signed value ${n.text}`;
  }
  // In a symmetric interval both signs can appear legitimately. When the quote has the same
  // two or three consecutive magnitudes, check the sign at each position in that reading.
  if (decimalsOnly && (claims.length === 2 || claims.length === 3)) {
    const starts = actual.map((_, i) => i).filter(i => claims.every((n, j) => Math.abs(actual[i + j]) === Math.abs(n.value)));
    if (starts.length && !starts.some(i => claims.every((n, j) => actual[i + j] === n.value)))
      return 'the signs at the estimate or interval limits conflict with the quoted reading';
  }
  if (/^[\p{L}(\[]/u.test(quote) && /[\p{L})\]%]$/u.test(quote) && source.includes(quote)) return '';
  // Square brackets around numbers can be the printed interval itself, even inside an elided quote.
  const numericQuote = quote.replace(/\[([^\]]*\d[^\]]*)\]/g, '($1)');
  return quoteFound(numericQuote, source, signedQuoteText(source), signedQuoteText) ? '' : 'the quote’s signed numbers do not match the printed passage';
}

// A numeric verification must bind the quote to the signed reading in the source.
export function checkedQuote(field, text, hay) {
  const claimed = field?.verdict === 'disagree' ? field.correct : field?.recorded;
  return !!field?.quote && quoteFound(field.quote, text, hay) && !confirmationConflict(claimed || '', field.quote, text, { direct: false });
}

/** The page read by text recognition a quote is on (its page in the text, else `given`), or null (tools/fulltext.mjs ocrPagesOf). */
export const ocrQuotePage = (quote, text, ocrPages, given = null) => ocrPageOf(quote, text, ocrPages, given, (q, page) => quoteFound(q, page));

/** A fingerprint of a full text (words and numbers only), so a proof made against one text is checked again when the text changes. */
export function fingerprint(text) {
  let h = 0x811c9dc5;
  for (const ch of normAlnum(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// the constants a derivation may use without finding them in the paper: unit conversions and percentages
const CONSTANTS = new Set(['1', '2', '7', '10', '12', '24', '52', '60', '100', '365', '365.25', '1000', '30.44', '30.4', '2.54']);   // 7: days in a week
const PROOF_MAX = 4000;   // the longest derivation or quote a decision stores
const FUNCS = /\bround\b|\b(?:sqrt|mean|median|sd|min|max)(?=\s*\()/g;   // a function name only before its bracket: "mean 34.65" stays a word
const medianOf = (...xs) => { const a = [...xs].sort((x, y) => x - y), k = a.length >> 1; return a.length ? (a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2) : NaN; };
const meanOf = (...xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const sdOf = (...xs) => { const m = meanOf(...xs); return xs.length > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)) : NaN; };
const roundTo = (x, d) => Number((Math.round(x * 10 ** d + 1e-9 * Math.sign(x)) / 10 ** d).toFixed(d));
/**
 * A derivation checked by arithmetic, never by a model. `how` is one step or several (";" or a new line between them); a step is an
 * expression and the numbers it gives, each joined by "=" or "→": "6.1 × 12 = 73.2", "3.49 × 12 = 41.88 → 41.9", "63.65 → 63.7",
 * "round(43.41, 1) = 43.4", "2.38 cm × 10 = 23.8 mm" (unit words are ignored). Only + − × ÷, brackets, round(x[, d]), sqrt(x), and mean(…),
 * sd(…) (the sample SD, n − 1), median(…), min(…) and max(…) of a list of numbers, such as a table's patient rows or an SE times sqrt(n); every number of an
 * expression must be in the paper, a unit constant, or given by an earlier step; each number after "=" or "→" must be the one before it
 * rounded to its decimals. Answers { ok, gives: [numbers the steps prove], takes: [the paper's numbers they start from] } or { problem }.
 */
export function checkDerivation(how, value, text, paperNumbers = numbersOf(text), signedPaperNumbers) {
  const steps = String(how || '').split(/[;\n]+/).map(x => x.trim()).filter(Boolean), gives = [], takes = [], subtractions = new Set();
  if (!steps.length) return { problem: 'no derivation' };
  for (const step of steps) {
    // a power: "x^2", "x²" (an SD worked out from printed individual scores, Van Buren 1978; 27 Nov 2026; sd(a, b, c, d) gives it directly)
    const parts = step.replace(/²/g, '^2').replace(/\^/g, '**').replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/(\d),(\d)/g, '$1.$2')
      .replace(/\b(?!round\b)(?!(?:sqrt|mean|median|sd|min|max)\s*\()[A-Za-zµ°]+\b|[°%]/g, ' ').split(/=|→|->/).map(x => x.trim());
    const expr = parts[0], claims = parts.slice(1);
    if (!expr || !/^[\d.\s+\-*/(),]*$/.test(expr.replace(FUNCS, ''))) return { problem: `"${step}" is not arithmetic of numbers (+ − × ÷, brackets, round, sqrt, mean, median, sd, min, max)` };
    const absent = [];
    for (const m of expr.matchAll(/\d+(?:\.\d+)?/g)) {
      const magnitude = String(Number(m[0]));
      const negativeLiteral = /(?:^|[(,+*/-])\s*-\s*$/.test(expr.slice(0, m.index));
      const operand = negativeLiteral ? String(-Number(m[0])) : magnitude;
      if (CONSTANTS.has(magnitude) || gives.includes(operand)) continue;
      const source = negativeLiteral ? (signedPaperNumbers ??= numbersOf(text, { signed: true })) : paperNumbers;
      if (!source.has(operand)) absent.push(operand); else takes.push(operand);
    }
    // a rounding precision written as round(x, d) is not a number of the paper
    const precisions = [...expr.matchAll(/round\([^,()]+,\s*(\d+)\s*\)/g)].map(m => m[1]);
    const missing = absent.filter(n => !precisions.includes(n));
    if (missing.length) return { problem: `${missing.join(', ')} in "${step}" not in the paper` };
    if (claims.some(c => !/^-?\d+(?:\.\d+)?$/.test(c))) return { problem: `"${step}": only a number may follow "=" or "→"` };
    let x;
    try { x = Function('round', 'sqrt', 'mean', 'sd', 'min', 'max', 'median', `"use strict"; return (${expr});`)((v, d) => (d == null ? (claims[0] != null ? roundTo(v, decimals(claims[0])) : v) : roundTo(v, d)), Math.sqrt, meanOf, sdOf, Math.min, Math.max, medianOf); } catch { return { problem: `"${step}" does not evaluate` }; }
    if (!Number.isFinite(x)) return { problem: `"${step}" is not a number` };
    for (const c of claims) {
      if (Math.abs(roundTo(x, decimals(c)) - Number(c)) > 1e-9) return { problem: `"${step}": ${+x.toFixed(6)} does not give ${c}` };
      x = Number(c); gives.push(String(Number(c)));
    }
    if (!claims.length) gives.push(String(x));
    // Recognize the same explicit subtraction if the value's prose repeats this verified step.
    const difference = /^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$/.exec(expr);
    if (difference) subtractions.add(`${Number(difference[1])}:${Number(difference[2])}`);
  }
  return { ok: true, gives, takes, subtractions };
}

/** What a settled value rests on: "quote" (found in the text), "derivation" (arithmetic checked), "decision" (a reviewer's judgement: an axiom), "nr". */
export function proofOf(field, value) {
  if (field?.settled) return field.settled.decision === 'derived' ? 'derivation' : field.settled.found ? 'quote' : 'decision';
  if (field?.verdict === 'not-in-paper' && NR.test(value)) return 'nr';
  return 'quote';
}

export const missingReading = value => /^(?:N\.?[RA]\.?|N\s*\/\s*[RA]|not (?:reported|available|applicable|found|stated|given|measured))(?=\s|$|[(:;,.])/i.test(String(value ?? '').trim());
const NR = /^(NR|NA|not reported|not applicable)\b/i;
/**
 * Whether a check's recorded text is still this value: the same text, or the text a cell shows for it with its qualifier in brackets. A value
 * whose bracketed words were moved to its qualifier (G1a; W10's outcome entries wrote "NR (not given)" as "NR" with the qualifier "not
 * given") is the same value, so its check stays where it was; a qualifier changed since then is a change.
 */
export const recordedIs = (recorded, value, qualifier = '') => recorded === value || (!!qualifier && recorded === `${value} (${qualifier})`);
/** A value's check as the comparisons read it: one recorded before the value's qualifier was split off reads as recorded for the value now. */
export const checkFor = (field, value, qualifier = '') => field && field.recorded !== value && recordedIs(field.recorded, value, qualifier) ? { ...field, recorded: value } : field;
/**
 * The state of one value: "settled" (proven by a found quote or a recorded decision), "challenged" (settled, and a later check disputes it with
 * a quote found in the text), "needs-quote" (agreed, but the quote is missing or not in the text), "open" (disagreement or not in the paper,
 * not yet decided), "stale" (changed since its check), "unchecked".
 */
export function valueState(field, value, hash = null, qualifier = '') {
  if (!field) return 'unchecked';
  if (field.coverage === 'stale' || !recordedIs(field.recorded, value, qualifier)) return 'stale';
  if (hash && field.settled?.textHash && field.settled.textHash !== hash) return 'stale';   // the full text changed since the decision
  if (field.settled) return field.challenge ? 'challenged' : 'settled';
  if ((field.verdict === 'not-in-paper' || (field.verdict === 'agree' && missingReading(value))) && field.coverage !== 'full') return 'unchecked';
  if (field.reviewRequired || field.ocr) return 'open';
  if (field.verdict === 'agree') return field.quote && field.found !== false && !confirmationConflict(value, field.quote, field.quote, { direct: false }) ? (field.challenge ? 'challenged' : 'settled') : 'needs-quote';
  if (field.verdict === 'not-in-paper' && NR.test(value)) return 'settled';
  return 'open';
}

/**
 * A new check merged into the last one: a settled value stays as it was (a disagreement with a found quote is kept beside it as `challenge`, one
 * without is dropped and counted); everything else takes the new check. Answers { fields, kept, challenged, dropped }.
 */
export function mergeCheck(prevFields = {}, nextFields = {}, values = [], text = '') {
  const hay = hayOf(text), fields = {}, out = { kept: 0, challenged: 0, dropped: 0 };
  for (const v of values) {
    const p = prevFields[v.key], n = nextFields[v.key];
    const st = valueState(p, v.value, null, v.qualifier);
    if (st === 'settled' || st === 'challenged') {
      fields[v.key] = { ...p };
      const agreesWithAbsence = n?.verdict === 'not-in-paper' && /^(?:NR|not reported)\b/i.test(v.value);
      if (n && !agreesWithAbsence && n.verdict !== 'agree' && n.verdict !== p.verdict) {
        if (checkedQuote(n, text, hay)) { fields[v.key].challenge = { verdict: n.verdict, ...(n.correct ? { correct: n.correct } : {}), why: n.why || '', quote: n.quote, ...(n.page != null ? { page: n.page } : {}), by: n.by || '', at: n.at || '' }; out.challenged++; }
        else out.dropped++;
      }
      out.kept++;
    } else if (n) fields[v.key] = { ...n, ...(n.quote ? { found: n.found !== false && checkedQuote(n, text, hay) } : {}) };
    else if (p) fields[v.key] = p;
  }
  return { fields, ...out };
}

const DECISIONS = new Set(['confirmed', 'kept', 'derived', 'not-in-paper', 'figure']);
/**
 * A reviewer's decision on a value, checked before it is recorded: `confirmed` and `figure` need a quote found in the text; `kept` (under the
 * table's conventions), `derived` (arithmetic from reported values, given in `how`) and `not-in-paper` need the reason. Answers { field } or { problem }.
 */
// `hashText` (default `text`): the text whose fingerprint marks the decision stale when it changes. tools/lykos-check-values.mjs finds a quote in
// the main text and the trial's read supplements but keeps the main text's fingerprint, so a decision made before stays current (17 Nov 2026).
export function settleField(prev, value, d, text, by, at = new Date().toISOString(), hashText = text) {
  const decision = String(d?.decision || '').trim().toLowerCase();
  if (!DECISIONS.has(decision)) return { problem: `decision "${d?.decision}" (use ${[...DECISIONS].join(', ')})` };
  if (d.value != null && String(d.value) !== value) return { problem: `the value is now ${JSON.stringify(value)}, not ${JSON.stringify(String(d.value))}` };
  const why = String(d.why || '').trim();
  if (!why) return { problem: 'no reason' };
  // a proof is stored whole or refused, never cut: a derivation or quote stored shortened no longer proves what was checked (Herrman 2019's
  // 700-character derivation was kept as its first 300, 17 Nov 2026)
  if (String(d.how || '').length > PROOF_MAX || String(d.quote || '').length > PROOF_MAX) return { problem: `the ${String(d.how || '').length > PROOF_MAX ? 'derivation' : 'quote'} is longer than ${PROOF_MAX} characters: split it` };
  if (decision === 'derived') {
    if (!String(d.how || '').trim()) return { problem: 'derived needs "how" (the arithmetic from the reported values)' };
    const signed = numbersOf(text, { signed: true }), c = checkDerivation(d.how, value, text, numbersOf(text), signed);
    if (c.problem) return { problem: `the derivation fails: ${c.problem}` };
    const left = numbersNotInPaper(value, signed, { signed: true, derived: c.gives, subtractions: c.subtractions });
    if (left.length) return { problem: `the derivation does not give ${left.join(', ')}` };
  }
  const quote = String(d.quote || '').trim(), found = quote ? quoteFound(quote, text) : false;
  if ((decision === 'confirmed' || decision === 'figure') && !found) return { problem: quote ? 'the quote is not in the full text' : 'no quote' };
  if (quote && !found) return { problem: 'the quote is not in the full text' };
  if (decision === 'confirmed') {
    const problem = confirmationConflict(value, quote, text);
    if (problem) return { problem };
  }
  const base = prev && prev.recorded === value ? { ...prev } : { verdict: decision === 'not-in-paper' ? 'not-in-paper' : 'agree', recorded: value };
  delete base.challenge;
  return { field: { ...base, settled: { decision, why: why.slice(0, 600), ...(d.how ? { how: String(d.how) } : {}), ...(d.rule ? { rule: String(d.rule).slice(0, 200) } : {}), ...(quote ? { quote, found } : {}), ...(d.page != null ? { page: d.page } : {}), ...(d.row ? { row: String(d.row).slice(0, 40) } : {}), ...(hashText ? { textHash: fingerprint(hashText) } : {}), by, at } } };
}

/** The outcome row a value key is in: "~o2" of out_change_sd~o2@arm1, "o2" of o2_change_sd; '' for a value of no outcome row. */
export const rowOf = key => (String(key || '').match(/^(o\d+)_|^out_\w+?(~o\d+)/) || []).slice(1).find(Boolean) || '';

/**
 * One decision that the paper does not report an outcome row's values (15 Nov 2026, assurance plan step 2): before, one reason was copied
 * into every NR cell of the row, so 4,964 Sham cells carried 639 reasons and each looked like a judgement of its own. `cells` are the row's
 * values ({ key, value, qualifier }, every arm); the decision covers its NR cells, each recorded with the row's name so the checker and the
 * audit count it once. A row with a reported value keeps it: the decision is about the NR cells only, and `columns` ("change_sd", "responders") narrows it.
 * Answers { fields: { key: field }, keys } or { problem }.
 */
export function settleRow(prevFields, row, cells, d, text, by, at = new Date().toISOString(), hashText = text) {
  const decision = String(d?.decision || '').trim().toLowerCase();
  if (decision !== 'not-in-paper') return { problem: `a row decision is not-in-paper, not "${d?.decision}"` };
  if (!row || !cells.length || cells.some(c => rowOf(c.key) !== row)) return { problem: `the cells are not all of outcome row ${row || '(none)'}` };
  const want = d.columns?.length ? new Set(d.columns.map(String)) : null;
  const nr = cells.filter(c => NR.test(String(c.value ?? '').trim()) && (!want || want.has(String(c.key).replace(/@.*/, '').replace(/~o\d+$/, '').replace(/^(?:out|o\d+)_/, ''))));
  if (!nr.length) return { problem: `outcome row ${row} has no NR value${want ? ' in those columns' : ''}` };
  const fields = {};
  for (const c of nr) {
    const r = settleField(checkFor(prevFields?.[c.key] || null, String(c.value), c.qualifier), String(c.value), { decision, why: d.why, row }, text, by, at, hashText);
    if (r.problem) return { problem: `${c.key}: ${r.problem}` };
    fields[c.key] = r.field;
  }
  return { fields, keys: nr.map(c => c.key) };
}

// ---- mechanical checks of one value ----------------------------------------------------------------------------------------------------

const num = t => Number(String(t).replace(/[−–]/g, '-').replace(',', '.'));
const decimals = t => (String(t).split(/[.,]/)[1] || '').length;
/** True when some count k of n gives the percentage p as written (rounded to its decimals). */
export function percentFits(p, n, places = decimals(p)) {
  const P = num(p), f = 10 ** places;
  if (!(n > 0) || !Number.isFinite(P)) return true;
  for (let k = 0; k <= n; k++) {
    const x = (100 * k) / n;
    if (Math.abs(Math.round(x * f + 1e-9) / f - P) < 1e-9) return true;
  }
  return false;
}

/** The arm size a value belongs to, from the arm label ("Arm 1 (n=32)") or the Arm (n) value. */
export const armSize = label => { const m = String(label || '').match(/\bn\s*=\s*(\d+)/i); return m ? Number(m[1]) : null; };

/**
 * The checks of one value that need no reading: [{ kind, level: "error"|"check", text }]. `n` the arm size when known. A count with its
 * percentage that do not match, a count above its denominator, a percentage that no count of the arm gives, an estimate outside its range
 * or interval.
 */
export function valueChecks(value, { n = null, paper = false } = {}) {
  const v = String(value || ''), out = [], used = [];
  for (const m of v.matchAll(/(\d+)\s*\/\s*(\d+)\s*\(\s*[≤≥<>]?\s*(\d+(?:[.,]\d+)?)\s*%\s*\)/g)) {
    const [k, N, p] = [Number(m[1]), Number(m[2]), m[3]];
    used.push([m.index, m.index + m[0].length]);
    if (k > N) out.push({ kind: 'count', level: 'error', text: `${m[0]}: the count is larger than its denominator` });
    else if (Math.abs((100 * k) / N - num(p)) > 0.5 * 10 ** -decimals(p) + 0.051) out.push({ kind: 'percent', level: 'error', text: `${m[0]}: ${k}/${N} is ${((100 * k) / N).toFixed(1)}%` });
  }
  // the reverse order a table often prints, "15.4% (1/26)": the same comparison
  for (const m of v.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*%\s*\(\s*(\d+)\s*\/\s*(\d+)\s*\)/g)) {
    const [p, k, N] = [m[1], Number(m[2]), Number(m[3])];
    used.push([m.index, m.index + m[0].length]);
    if (k > N) out.push({ kind: 'count', level: 'error', text: `${m[0]}: the count is larger than its denominator` });
    else if (N > 0 && Math.abs((100 * k) / N - num(p)) > 0.5 * 10 ** -decimals(p) + 0.051) out.push({ kind: 'percent', level: 'error', text: `${m[0]}: ${k}/${N} is ${((100 * k) / N).toFixed(1)}%` });
  }
  // in a paper's text layer a slash joins anything (DOIs, dates, table columns): only the value's own counts are compared
  if (!paper) for (const m of v.matchAll(/(?<![\d/])(\d+)\s*\/\s*(\d+)(?![\d/])/g)) if (Number(m[1]) > Number(m[2]) && !used.some(([a, b]) => m.index >= a && m.index < b)) out.push({ kind: 'count', level: 'error', text: `${m[0]}: the count is larger than its denominator` });
  if (n && !/\b(whole|entire|overall|total) (cohort|series|sample|population)\b/i.test(v)) for (const m of v.matchAll(/(?<![\d.,/])(\d+(?:[.,]\d+)?)\s*%\s*(female|male|women|men|of patients)?/gi)) {
    if (used.some(([a, b]) => m.index >= a && m.index < b)) continue;
    if (/^(female|male|women|men)$/i.test(m[2] || '') && !percentFits(m[1], n)) out.push({ kind: 'percent', level: 'check', text: `${m[0]}: no count out of ${n} gives ${m[1]}%` });
  }
  const rangeWord = paper ? '(?:range|IQR|95\\s*%\\s*CI|CI)' : '(?:range|IQR|95\\s*%\\s*CI|CI)?';
  for (const m of v.matchAll(new RegExp(`(?<!±\\s*)(?<!\\bof\\s+)(?<![\\d.,])(-?\\d+(?:[.,]\\d+)?)\\s*\\(\\s*${rangeWord}[:\\s]*(-?\\d+(?:[.,]\\d+)?)\\s*(?:–|—|-|to)\\s*(-?\\d+(?:[.,]\\d+)?)\\s*\\)`, 'gi'))) {
    const [x, a, b] = [num(m[1]), num(m[2]), num(m[3])];
    if (a <= b && (x < a || x > b)) out.push({ kind: 'range', level: 'error', text: `${m[0]}: the estimate is outside its range or interval` });
  }
  for (const m of v.matchAll(/±\s*-\s*\d/g)) out.push({ kind: 'sd', level: 'error', text: `${m[0]}: a negative SD` });
  return out;
}

// Read only a range that the passage identifies. A lowercase e between unsigned
// integers is ambiguous in PDFs that also misencode the dash in reference spans.
function encodedInterval(source, match, ranges) {
  const pair = /^(\d+)e(\d+)$/.exec(match[0]);
  if (!pair || Number(pair[1]) >= Number(pair[2])) return null;
  const left = source.slice(Math.max(0, match.index - 40), match.index);
  const right = source.slice(match.index + match[0].length, match.index + match[0].length + 60);
  if (/\b(?:to|through)\s*$/i.test(left) || /^\s*(?:[-–—]|to\b|through\b)/i.test(right)) return null;
  if (/\bduring\s+(?:days|weeks|months|years)\s*$/i.test(left)) return pair.slice(1);
  if (!ranges.has(match[0])) return null;
  const median = /^\s+(?:days?|weeks?|months?|years?)\s*\(median\s+(\d+(?:\.\d+)?)/i.exec(right);
  return pair[1] === '0' || /\b(?:range|score)\s*[,:(]?\s*$/i.test(left)
    || (median && Number(pair[1]) <= Number(median[1]) && Number(median[1]) <= Number(pair[2]))
    ? pair.slice(1) : null;
}

/**
 * The numbers of a text as values, for "is this number in the paper": "2,38" and "2.38" alike, "1,417" also as 1417, and each decimal also
 * as it rounds to fewer decimals (62.18 gives 62.2 and 62), since a table may round what the paper reports.
 */
export function numbersOf(text, { signed = false, rangeValue = '', sourceText = text } = {}) {
  const set = new Set();
  // each rounding half up, as roundTo and a table do (toFixed would give 7.85 → 7.8 from the binary value)
  const add = t => { const x = Number(t); if (!Number.isFinite(x)) return; set.add(String(x)); const d = (String(t).split('.')[1] || '').length; for (let k = 0; k < d; k++) set.add(String(roundTo(x, k))); };
  const source = signed ? printedNumbers(text) : String(text || '').normalize('NFKC');
  // Some PDF fonts also print a reference span such as [3–5] as "[3e5]". Only read
  // a bare lowercase e as a dash when the source shows that encoding and the bounds
  // match the recorded interval or the passage explicitly names a period of time.
  let encodedReferences;
  const ranges = new Set([...String(rangeValue).matchAll(/(?<![\w.,+−-])(\d+)\s*(?:[–—-]|\bto\b)\s*(\d+)(?![\w.]|,\d)/g)].map(m => m[1] + 'e' + m[2]));
  for (const m of source.matchAll(signed ? /-?\d+(?:[.,·]\d+)*(?:e[+−-]?\d+)?/gi : /\d+(?:[.,·]\d+)*(?:e[+−-]?\d+)?/gi)) {
    const t = m[0];
    if (/e/i.test(t)) {
      const bounds = encodedInterval(source, m, ranges);
      if (bounds && (encodedReferences ??= /\[\s*\d+e\d+\s*\]/.test(sourceText))) {
        for (const bound of bounds) add(bound);
        continue;
      }
      const value = Number(t.replace(/[,·]/g, '.').replace('−', '-'));
      if (Number.isFinite(value)) set.add(String(value));
      continue;
    }
    add(t.replace(/[,·]/g, '.').replace(/\.(?=.*\.)/g, ''));
    add(t.replace(/,/g, '').replace('·', '.'));
    for (const piece of t.split(/[.,·]/)) add(piece);
  }
  return set;
}

/** The decimal numbers of a value that are not in the paper: derived (should say so) or misread. Whole numbers are too common to tell. */
export function numbersNotInPaper(value, paperNumbers, { signed = false, derived = [], subtractions } = {}) {
  let reading = String(value || '').normalize('NFKC');
  if (signed && subtractions?.size) {
    // A spaced mathematical minus in a repeated operation separates two operands.
    // Keep a unary sign on either operand and leave unrelated signed values alone.
    reading = reading.replace(/(?<![\p{L}\d.,+−-])([−-]?\d+(?:\.\d+)?)\s+−\s+([−-]?\d+(?:\.\d+)?)(?![\p{L}\d.]|,\d)/gu,
      (match, left, right) => subtractions.has(`${Number(left.replace('−', '-'))}:${Number(right.replace('−', '-'))}`)
        ? `${left} ; ${right}` : match);
  }
  const out = [], v = signed ? printedNumbers(reading) : reading;
  // the percentage of a count over its denominator is arithmetic that valueChecks compares; it is not looked for in the paper
  const pct = [...v.matchAll(/\d+\s*\/\s*\d+\s*\(\s*[≤≥<>]?\s*(\d+(?:[.,]\d+)?)\s*%\s*\)/g)].map(m => [m.index, m.index + m[0].length]);
  for (const m of v.matchAll(signed ? /-?(?:\d+[.,]\d+(?:e[+−-]?\d+)?|\d+e[+−-]?\d+)/gi : /(?:\d+[.,]\d+(?:e[+−-]?\d+)?|\d+e[+−-]?\d+)/gi)) {
    if (pct.some(([a, b]) => m.index >= a && m.index < b)) continue;
    const x = String(Number(m[0].replace(',', '.').replace('−', '-')));
    if (!paperNumbers.has(x) && !derived.includes(x) && !out.includes(m[0])) out.push(m[0]);
  }
  return out;
}

/** A value read off a figure must say so (≈); a check that read it from a figure while the value has no ≈ is listed. */
export function figureRead(value, field) {
  const approx = /≈|~\s*\d/.test(String(value || ''));
  const said = /\b((read|estimated|taken|measured) (off|from) (the )?(plot|graph|chart|figure|fig\.)|digiti[sz]ed|from the (plot|graph|chart))/i.test(`${field?.why || ''} ${field?.settled?.why || ''}`);
  return approx || said ? { approx, said } : null;
}

/** Paper-internal discrepancies (reported as the paper's, never fixed): n/N (p%) that do not match, intervals that miss their estimate. */
export function paperChecks(text) {
  const out = [];
  const pages = String(text || '').split('\f');
  pages.forEach((pg, i) => {
    for (const c of valueChecks(pg.replace(/\s+/g, ' '), { paper: true })) if (c.level === 'error') out.push({ page: i + 1, ...c });
  });
  return out;
}

// ---- tables read twice -----------------------------------------------------------------------------------------------------------------

const cellNorm = c => String(c ?? '').normalize('NFKC').replace(/[−–—]/g, '-').replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, ' ').trim().toLowerCase();
/**
 * Two readings of one table compared cell by cell: `a`, `b` { rows: [[cell, …], …] } (the text layer's and the page image's). Answers
 * [{ row, col, a, b }] for every cell that differs, a missing cell included.
 */
export function compareTables(a, b) {
  const ra = a?.rows || [], rb = b?.rows || [], out = [];
  for (let r = 0; r < Math.max(ra.length, rb.length); r++) {
    const x = ra[r] || [], y = rb[r] || [];
    for (let c = 0; c < Math.max(x.length, y.length); c++) if (cellNorm(x[c]) !== cellNorm(y[c])) out.push({ row: r + 1, col: c + 1, a: x[c] ?? '(missing)', b: y[c] ?? '(missing)' });
  }
  return out;
}

/** The pages of a full text (form feeds) that carry a table caption: [{ page, captions }]. */
export function tablePages(text) {
  return String(text || '').split('\f').map((pg, i) => ({ page: i + 1, captions: [...new Set([...pg.matchAll(/^\s*(Table\s+[0-9IVX]+[a-z]?)\b/gim)].map(m => m[1].replace(/\s+/g, ' ')))] })).filter(x => x.captions.length);
}

// A change and its interval can both be inside the interval after only one was sign-flipped.
// Interpret only an explicit recorded convention. A printed or quoted sign does not set the review's convention.
function changeDirection(note) {
  const text = String(note || '').toLowerCase();
  const endFirst = /\b(?:end|endpoint|follow-up) minus baseline\b/.test(text);
  const baseFirst = /\bbaseline minus (?:end|endpoint|follow-up)\b/.test(text);
  if (endFirst || baseFirst) return endFirst === baseFirst ? '' : endFirst ? 'end minus baseline' : 'baseline minus end';
  return /\bof the decrease\b/.test(text) ? 'baseline minus end' : '';
}

function checkChangeIntervals(values, rows) {
  const groups = new Map();
  for (let i = 0; i < values.length; i++) {
    // The repeated outcome schema and the earlier numbered-column form, always within the same arm.
    const m = /^(out|o\d+)_change_(mean|ci|ci_low|ci_high)((?:~[^@]+)?(?:@.+)?)$/.exec(values[i].key);
    if (!m) continue;
    const key = m[1] + m[3];
    if (!groups.has(key)) groups.set(key, {});
    groups.get(key)[m[2]] = { cell: values[i], audit: rows[i] };
  }
  const number = x => {
    const value = String(x?.cell.value ?? '').trim().replace(/^≈\s*/, '').replace('−', '-').replace(',', '.');
    return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value) ? Number(value) : NaN;
  };
  const direction = x => {
    if (!x) return '';
    const note = changeDirection([x.cell.value, x.cell.qualifier].filter(Boolean).join(' '));
    const decision = x.audit.field;
    const recordedAs = /\brecorded (?:here )?as ((?:end|endpoint|follow-up|baseline) minus (?:end|endpoint|follow-up|baseline))\b/i.exec(decision?.settled?.why || '');
    return note || (recordedAs && recordedIs(decision?.recorded, x.cell.value, x.cell.qualifier) ? changeDirection(recordedAs[1]) : '');
  };
  const percentScale = x => {
    // A 95% CI can describe points. Only a percentage unit or an explicit percentage change describes the estimate's scale.
    const cell = x?.cell || {};
    return /^(?:%|(?:percentage|percent)(?: points?)?)$/i.test(String(cell.unit || '').trim()) ||
      /(?:\b(?:percentage|percent)|%)\s+(?:decrease|reduction|improvement|change)|\b(?:decrease|reduction|improvement|change)\s+(?:in |as )?(?:(?:percentage|percent)\b|%)/i.test([cell.value, cell.qualifier].join(' '));
  };
  for (const { mean, ci, ci_low, ci_high } of groups.values()) {
    if (!mean) continue;
    const interval = ci || ci_low;
    if (!interval) continue;
    const low = number(ci_low), high = number(ci_high), estimate = number(mean);
    const convention = direction(mean), intervalConvention = direction(ci);
    const sameScale = percentScale(mean) === percentScale(interval);
    if (sameScale && convention && intervalConvention && convention !== intervalConvention) {
      interval.audit.checks.push({ kind: 'change-ci-direction', level: 'warn', text: `the change mean uses ${convention}, but its interval uses ${intervalConvention}; check the printed signs and both limits` });
    } else if (Number.isFinite(low) && Number.isFinite(high) && (low > high || (sameScale && Number.isFinite(estimate) && (estimate < low || estimate > high)))) {
      interval.audit.checks.push({ kind: 'change-ci-range', level: 'warn', text: `check the mean change (${mean.cell.value}) against its recorded interval (${ci_low.cell.value} to ${ci_high.cell.value})` });
    }
  }
}

// A time label copied between crossover arms can name the sham phase for the active result.
function checkSharedPeriodLabels(values, rows, arms) {
  const labels = new Map(arms.map(a => [a.id, a.label]));
  const repeated = new Map();
  for (const v of values) {
    const arm = /^arm_n@(.+)$/.exec(v.key)?.[1];
    if (arm) labels.set(arm, [labels.get(arm), v.value].filter(Boolean).join(' '));
  }
  for (const [i, v] of values.entries()) {
    const m = /^((?:out|o\d+)_time(?:~[^@]+)?)@(.+)$/.exec(v.key);
    if (!m) continue;
    const value = String(v.value || '').trim().toLowerCase().replace(/\s+/g, ' ');
    // A medication-off assessment can be shared legitimately. Only name explicit stimulation phases.
    const phase = /\b(?:stimulator|stimulation)[- ](off|on) (?:period|condition|block)\b/.exec(value)?.[1];
    if (!phase) continue;
    const label = labels.get(m[2]) || '', sham = /\b(?:sham|placebo)\b/i.test(label), active = /\bactive\b/i.test(label);
    if (sham === active) continue;
    const key = m[1] + ':' + value;
    if (!repeated.has(key)) repeated.set(key, []);
    repeated.get(key).push({ i, role: active ? 'on' : 'off', phase });
  }
  for (const group of repeated.values()) {
    if (new Set(group.map(x => x.role)).size < 2) continue;
    for (const x of group) if (x.phase !== x.role) {
      rows[x.i].checks.push({ kind: 'arm-period', level: 'warn', text: 'oppositely labelled arms share this stimulation-period description; check the arm and the period against the source row' });
    }
  }
}

/** One study's audit: every value's state and its mechanical findings. `values` from valuesToCheck; `field(key)` its stored check; `countFields`
 * the columns read as counts. Each value: { key, value, state, proof, checks, missing, unproven (what its proof does not show), figure }. */
export function auditStudy({ values, fields = {}, text = '', hashText = text, arms = [], countFields = null, ocrPages = [], websitePassage = null, pinnedReadings = null }) {
  const primaryText = text, primaryNumbers = numbersOf(text), hash = hashText ? fingerprint(hashText) : null, sizes = new Map(arms.map(a => [a.id, armSize(a.label)])), out = [];
  let signedPrimaryNumbers;
  for (const v of values) {
    // the proof is checked against the text now, not taken from the record
    const f0 = checkFor(fields[v.key], v.value, v.qualifier);
    const pinned = f0?.settled?.pinned ? pinnedReadings?.get(v.key) || {problem:'Source proof has not been replayed'} : null;
    const web = f0?.source_locator?.source === 'website';
    const text = web ? (websitePassage?.(f0.source_locator) || '') : primaryText;
    const nums = web ? numbersOf(text) : primaryNumbers;
    const f = f0?.quote && (web || text) ? { ...f0, found: checkedQuote(f0, text) } : f0;
    const state = pinned?.problem ? 'stale' : valueState(f, v.value, hash), n = sizes.get(v.arm) || (arms.length ? null : armSize(values.find(x => /arm_n/.test(x.key))?.value));
    const checks = NR.test(v.value) ? [] : valueChecks(v.value, { n });
    if (pinned?.problem) checks.push({kind:'pinned-source',level:'error',text:pinned.problem});
    let missing = text && !NR.test(v.value) && !f?.settled ? numbersNotInPaper(v.value, nums) : [];
    const fig = figureRead(v.value, f);
    // a derivation must prove every number of the value that is not in the paper; one that proves nothing needed is left alone
    // a recorded derivation is checked every time, needed or not: a value counted as derived must rest on arithmetic that holds
    if (f?.settled?.decision === 'derived' && text) {
      const signed = web ? numbersOf(text, { signed: true }) : (signedPrimaryNumbers ??= numbersOf(primaryText, { signed: true }));
      const d = checkDerivation(f.settled.how, v.value, text, nums, signed);
      if (d.problem) checks.push({ kind: 'derivation', level: 'error', text: `the recorded derivation fails: ${d.problem}` });
      missing = numbersNotInPaper(v.value, signed, { signed: true, derived: d.gives, subtractions: d.subtractions });
    }
    // a column the synthesis counts from (`countFields`: the text-counts columns) must read as counts, or its tables and figures show NR
    for (const c of NR.test(v.value) || !countFields?.has(v.field) ? [] : unreadableCounts(v.value)) checks.push({ kind: 'count-text', level: 'error', text: `"${c.text}" is not readable as a count (${c.reason}); a table or figure built from it shows NR` });
    const proof = state === 'settled' ? proofOf(f, v.value) : '';
    const unproven = !pinned && (proof === 'quote' || proof === 'derivation') ? proofGaps(v.value, f, { n, text }) : [];
    // a quote from a page read by text recognition is less certain: its page, so the proof is counted apart (ocrPage)
    const pq = !pinned && proof === 'quote' ? (f.settled?.found ? f.settled : f) : null, ocrPage = !web && pq?.quote && text ? ocrQuotePage(pq.quote, text, ocrPages, pq.page) : null;
    out.push({ key: v.key, value: v.value, state, proof, checks, missing, unproven, figure: fig && fig.said && !fig.approx ? 'read from a figure without ≈' : '', field: f, ...(ocrPage != null ? { ocrPage } : {}) });
  }
  checkChangeIntervals(values, out);
  checkSharedPeriodLabels(values, out, arms);
  return out;
}

// ---- what a proof shows ----------------------------------------------------------------------------------------------------------------

const WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90, double: 2 };
/** A text with its English number words as digits ("forty-five" 45, "Twelve" 12), so a quote that spells a count shows it. */
export function numberWordsAsDigits(text) {
  const w = Object.keys(WORDS).join('|');
  return String(text || '').replace(new RegExp(`\\b(${w})(?:[\\s-]+(one|two|three|four|five|six|seven|eight|nine))?\\b`, 'gi'), (m, a, b) => {
    const x = WORDS[a.toLowerCase()], y = b ? WORDS[b.toLowerCase()] : 0;
    return ` ${x >= 20 && x % 10 === 0 ? x + y : x}${b && !(x >= 20 && x % 10 === 0) ? ` ${y}` : ''} `;
  });
}

/**
 * The parts of a value its proof must show: each number, and each label that carries a number (L3, T11, S1, Q4, D2), checked as the label.
 * Left out: the percentage of an n/N (recomputed by valueChecks) and an arm's index ("Arm 1"). Answers { numbers: ["59", "62.2"], labels: ["L3"] }.
 */
export function valueParts(value) {
  let v = String(value || '').normalize('NFKC');
  v = v.replace(/(\d+\s*\/\s*\d+)\s*\(\s*[≤≥<>]?\s*\d+(?:[.,]\d+)?\s*%\s*\)/g, '$1').replace(/\bArm\s+\d+\b/gi, ' ');
  const labels = [...new Set([...v.matchAll(/\b([A-Z]{1,2})(\d{1,2})\b/g)].map(m => m[0]))];
  v = v.replace(/\b[A-Z]{1,2}\d{1,2}\b/g, ' ');
  const numbers = [...new Set([...v.matchAll(/\d+(?:[.,]\d+)?/g)].map(m => String(Number(m[0].replace(',', '.')))))];
  return { numbers, labels };
}

const NEGATION = /\b(no|none|not|nor|neither|without|never|nil|absent|free of)\b|n't\b/i;
/**
 * The numbers and labels of a settled value that its proof does not show. Shown: in a quote of its check or its decision that is found in
 * the text (number words count), given or used by its recorded derivation, a denominator that is the arm's size (proven by the arm's own
 * value), a zero the quote states as an absence ("no screw loosening") or that a named table convention gives (`settled.rule`, listed with
 * the axioms), or the lower end of a scale ("0–100"). A quote that does not show a
 * number proves something else; the value is listed until a quote or a derivation shows it. Answers ["59", "L3"].
 */
export function proofGaps(value, field, { n = null, text = '' } = {}) {
  if (!field || NR.test(String(value || ''))) return [];
  const st = field.settled || {};
  const quotes = [field.quote, st.quote].filter(q => q && (!text || quoteFound(q, text)));
  const shown = numbersOf(numberWordsAsDigits(quotes.join(' \n ')), { rangeValue: value, sourceText: text });
  if (st.decision === 'derived' && st.how) {
    for (const m of String(st.how).matchAll(/\d+(?:[.,]\d+)?/g)) { const x = String(Number(m[0].replace(',', '.'))); shown.add(x); for (const k of [0, 1, 2]) shown.add(String(roundTo(Number(x), k))); }
  }
  const qn = normAlnum(quotes.join(' '));
  // a number read off a figure (≈) is proven by the figure decision and its legend, not by a quote of the number
  const v0 = String(value || '').normalize('NFKC'), v = st.decision === 'figure' ? v0.replace(/≈\s*[-−–+±]?\s*\d+(?:[.,]\d+)?/g, ' ')   /* a sign or ± after ≈ is part of the read (31 Oct 2026: "≈−1.25" was not seen as one) */ : v0, { numbers, labels } = valueParts(v);
  const dens = new Set([...v.matchAll(/\d+\s*\/\s*(\d+)/g)].map(m => m[1]));
  const scaleLow = /(^|[^\d.])0\s*[–-]\s*\d/.test(v);
  // a figure decision reads what only the figure prints (a flow diagram's counts): a number absent from the whole text is the figure's
  const paperNums = st.decision === 'figure' && text ? numbersOf(text) : null;
  const gaps = numbers.filter(x => {
    if (shown.has(x) || (paperNums && !paperNums.has(x))) return false;
    if (n && x === String(n) && dens.has(x)) return false;
    // a zero the paper states as an absence, or one a named table convention gives ("rule": complications reported in full, the event not among them)
    if (x === '0' && (NEGATION.test(quotes.join(' ')) || scaleLow || st.rule)) return false;
    return true;
  });
  // a thoracic level may be written T11 or Th11
  for (const l of labels) if (!qn.includes(normAlnum(l)) && !(/^T\d/.test(l) && qn.includes(`th${l.slice(1)}`))) gaps.push(l);
  return gaps;
}

/** The segments of a value that name a count ("PJK 1/25 (4.0%), counted among …") but that count-text cannot read; a bound is meant. */
export function unreadableCounts(value) {
  const { items, unreadable } = parseCountText(value);
  return [...items, ...unreadable].filter(i => i.status !== 'count' && i.status !== 'missing' && /\d+\s*\/\s*\d+/.test(i.text) && !/bound/.test(i.reason || ''));
}

// ---- proof import --------------------------------------------------------------------------------------------------------------------

/**
 * Proof import (31 Oct 2026, plan item 1): the decision a value's own source quotes make, or why they make none. A workbook imported with a
 * "— Source:" quote in each cell keeps those quotes as the value's evidence (folder-init.mjs); before, they were never checked, so every
 * value read as unchecked and a model was paid to find what the extractor had already quoted. `record` the stored value (its `evidence`),
 * `value` its text, `arm` "arm1"… or ''. Only a quote found verbatim in the text counts, and the quotes must show every number and label of
 * the value (proofGaps), and for a value without numbers name one of its words; otherwise nothing is decided and the value stays for the
 * audit. Answers { decision: { decision: 'confirmed', why, quote, page } } or { skip: 'nr' | 'judgement' | 'no-quote' | 'not-found' | 'gaps', gaps? }.
 */
const JUDGEMENT = /^(yes|no|unclear|none|partly|partial|probably (yes|no)|not (stated|done|assessed|tested|blinded))\b/i;
export function evidenceProof(record, value, text, { arm = '', n = null } = {}) {
  const v = String(value ?? '');
  if (NR.test(v.trim())) return { skip: 'nr' };
  // a judgement (yes, no, unclear, none) or an absence is the reviewer's reading of the whole paper: a quote cannot prove it
  if (JUDGEMENT.test(v.trim())) return { skip: 'judgement' };
  const armNo = /^arm(\d+)$/.exec(arm || '')?.[1];
  const ev = (record?.evidence || []).filter((e, i) => i > 0 && e?.quote && !e.title && (!armNo || e.arm == null || String(e.arm) === armNo));
  if (!ev.length) return { skip: 'no-quote' };
  const hay = hayOf(text), found = [...new Set(ev.map(e => String(e.quote).trim()).filter(q => quoteFound(q, text, hay)))];
  if (!found.length) return { skip: 'not-found' };
  // the fewest found quotes that show every number: one first, then all of them joined (each still found on its own)
  const gapsOf = qs => proofGaps(v, { settled: { decision: 'confirmed', quote: qs.join(' … '), found: true } }, { n, text: '' });
  let use = found.find(q => !gapsOf([q]).length && quoteFound(q, text, hay)), gaps = [];
  if (!use) { gaps = gapsOf(found); if (gaps.length) return { skip: 'gaps', gaps }; use = found.join(' … '); }
  if (!valueParts(v).numbers.length) {
    // a value of words: at least two thirds of its words outside brackets (4 letters or more) are in the quote
    const words = [...new Set(v.normalize('NFKC').replace(/\([^)]*\)/g, ' ').toLowerCase().match(/\p{L}{4,}/gu) || [])];
    const qn = normAlnum(use), seen = words.filter(w => qn.includes(normAlnum(w)));
    if (words.length && seen.length * 3 < words.length * 2) return { skip: 'gaps', gaps: words.filter(w => !seen.includes(w)) };
  }
  const pages = String(text || '').split('\f'), first = String(use).split(' … ')[0];
  const at = pages.findIndex(pg => quoteFound(first, pg));
  const cells = ev.filter(e => use.includes(String(e.quote).trim())).map(e => e.locator?.cell).filter(Boolean);
  return { decision: { decision: 'confirmed', why: `The extraction's own source quote${cells.length > 1 ? 's' : ''} (${ev[0].path?.split('/').pop() || 'evidence'}${cells.length ? `, ${cells.join(', ')}` : ''}) found word for word in the full text (proof import)`, quote: use, ...(at >= 0 ? { page: at + 1 } : {}) } };
}
