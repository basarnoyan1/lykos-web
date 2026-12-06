// What a value written as prose holds (plan §4.15j, "Keys read from prose"): its leading number with the unit right after it, or its
// leading level, so a field such as "14 months (…)", "87 (100 enrolled; …)" or "Yes (results only in the supplement)" can be filtered,
// grouped and charted. Pure and a leaf (it imports nothing): the summary page, the query and the change synthesis read numbers through it.
// The cell readers (isMissing, leadNumber, weeksOf) are the change synthesis' own (lib/change-rows.mjs re-exports them), so a number the
// page shows is the number the synthesis read.

/** A cell that says nothing was reported or that it does not apply. */
export const isMissing = s => !s || /^(NR|NA|not reported|not applicable)\b/i.test(String(s).trim());
const toAscii = s => String(s).replace(/[−–]/g, '-');
const NUM = '[−\\-–+]?\\d+(?:\\.\\d+)?';
/** The leading number of a cell: { v, approx, label, raw } or null. Accepts "≈−3.5 (...)", "median 7", "12 (SE)", "29.7 days ...". */
export function leadNumber(s) {
  const m = String(s).trim().match(new RegExp(`^(?:(median|mean|Mean|Median)\\s+)?(≈)?\\s?(${NUM})(?![\\d/])`));
  if (!m) return null;
  return { v: Number(toAscii(m[3]).replace('+', '')), approx: !!m[2], label: (m[1] || '').toLowerCase(), raw: m[3] };
}
/** Weeks from the first duration in a time text: { weeks, token, factor, n } or null. */
export function weeksOf(s) {
  const t = String(s);
  const pats = [[/(\d+(?:\.\d+)?)[- ](?:weeks?|wk)\b/i, 1], [/\bweek[- ](\d+(?:\.\d+)?)/i, 1], [/(\d+(?:\.\d+)?)[- ]months?\b/i, 52.143 / 12],
    [/\bmonth[- ](\d+(?:\.\d+)?)/i, 52.143 / 12], [/(\d+(?:\.\d+)?)[- ]days?\b/i, 1 / 7], [/\bday[- ](\d+(?:\.\d+)?)/i, 1 / 7]];
  let best = null;
  for (const [rx, f] of pats) { const m = t.match(rx); if (m && (best == null || m.index < best.i)) best = { i: m.index, n: Number(m[1]), f, token: m[0] }; }
  return best ? { weeks: Math.round(best.n * best.f * 100) / 100, token: best.token, factor: best.f, n: best.n } : null;
}

// ---- a field's number -------------------------------------------------------------------------------------------------------------
// Time units in weeks (the factors weeksOf uses), and the percent, which is its own unit.
const UNITS = [['day', /^(?:days?|d)$/i, 1 / 7], ['week', /^(?:weeks?|wks?|wk)$/i, 1], ['month', /^(?:months?|mo|mos)$/i, 52.143 / 12],
  ['year', /^(?:years?|yrs?|y)$/i, 52.143], ['%', /^%$/, null]];
const unitOfWord = w => UNITS.find(([, rx]) => rx.test(w))?.[0] || '';
const factor = u => UNITS.find(([n]) => n === u)?.[2];
/** The unit a field's label names ("Sham phase weeks", "Female (%)", "Follow-up (months)"), or ''. */
export function labelUnit(label) {
  const t = String(label || '');
  if (/%|percent/i.test(t)) return '%';
  const m = t.match(/\b(days?|weeks?|months?|years?)\b/i);
  return m ? unitOfWord(m[1]) : '';
}
// the parts of a text outside its brackets ("29.3 (SD 12.5); range 18–52" → "29.3 ; range 18–52")
const outside = t => { let x = t, was; do { was = x; x = x.replace(/\([^()]*\)|\[[^[\]]*\]/g, ' '); } while (x !== was); return x; };
// a number with its thousands grouped ("1,200") or not
const GROUPED = '[−\\-–+]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?';
// a gloss that makes the number depend on something the cell names: a sequence or an order of periods, a condition, an alternative (the
// change synthesis' rule for its weeks to sham, lib/change-rows.mjs, so the page's key and the synthesis' moderator read the same number)
const DEPENDS = /sequence|\bfirst\b|\bsecond\b|\bif\b|\bor \d|\bwhichever\b/i;

/**
 * One number read from a value: { v, unit, approx } or null. The leading number (≈, "mean" or "median" before it allowed) with the unit
 * written right after it ("2 days", "14 months", "2-week"); a bare number keeps the field's unit. Not a single number: a range or a bound
 * ("2–4", "34.8 to 86.9", "≥4"), a decade ("40s"), a count of a total ("3/8"), or a value that depends on something the cell names
 * ("17.4 (if Off came first); 32.4 …", "7 (off-first sequence; …)", "14 / 22"). "None" is 0 when the field holds numbers (`noneIsZero`).
 */
export function readNumber(text, { noneIsZero = false } = {}) {
  const t = String(text ?? '').trim();
  if (!t || isMissing(t)) return null;
  if (noneIsZero && /^none\b/i.test(t) && !/^none[^(]*\d/i.test(outside(t))) return { v: 0, unit: '', approx: false };
  const m = new RegExp(`^(?:(?:median|mean)\\s+)?(≈|~)?\\s?(${GROUPED})(?:\\s?[-\\s]?(days?|weeks?|wks?|months?|mos?|years?|yrs?|%)(?![a-z]))?`, 'i').exec(t);
  if (!m) return null;
  const rest = t.slice(m[0].length), after = outside(rest);
  if (/^[\d/.,]|^[a-z]/i.test(rest) && !/^\s/.test(rest) && !m[3]) return null;          // "40s", "3/8", "1,200" read wrongly
  if (/^\s*(?:[–—-]|to\s+[−-]?\d|and\s+\d)/i.test(rest)) return null;                       // a range
  if (/[;/]\s*≈?[−-]?\d|\bor\s+\d|\band\s+\d+(?:\.\d+)?\s*(?:\(|$)/i.test(after)) return null; // a second value beside it
  if (DEPENDS.test(rest)) return null;                                                       // a value that depends on an order or a condition
  return { v: Number(toAscii(m[2]).replace(/[+,]/g, '')), unit: m[3] ? unitOfWord(m[3]) : '', approx: !!m[1] };
}

/** A number in `unit`: a time read in another time unit converted (two decimals), a number with no unit or the same unit as it is. */
export function inUnit(n, unit) {
  if (!n) return null;
  if (!n.unit || !unit || n.unit === unit) return n.v;
  const a = factor(n.unit), b = factor(unit);
  return a && b ? Math.round(n.v * a / b * 100) / 100 : null;
}

const NUMBER_SHAPE = /^(?:(?:median|mean)\s+)?[≈~≥≤<>]?\s?[−-]?\d|^none\b/i;
/**
 * A field's number key from its values (texts): { unit, read(text) → number | null, held, of } when most values read as one number
 * (`share` of those not missing, at least `min`), else null. The unit is the label's, else the one most values write; a value in another
 * time unit is converted to it, so "Washout" over "2 days", "2 weeks" and "4 (4-week washout)" reads 0.29, 2 and 4 weeks.
 */
export function numberKey(texts, { label = '', share = 0.6, min = 3 } = {}) {
  const filled = texts.map(t => String(t ?? '').trim()).filter(t => t && !isMissing(t));
  if (filled.length < min) return null;
  // the field's kind is its shape (values that open with a number, a bound or "None"); the value is the strict reading, so a field whose
  // values often depend on a sequence ("17.4 (if Off came first); 32.4 …") is still a number field, those values holding none
  const opts = { noneIsZero: true }, shaped = filled.filter(t => NUMBER_SHAPE.test(t)).length, reads = filled.map(t => readNumber(t, opts)).filter(Boolean);
  if (reads.length < min || shaped / filled.length < share) return null;
  const tally = new Map(); for (const r of reads) if (r.unit) tally.set(r.unit, (tally.get(r.unit) || 0) + 1);
  const unit = labelUnit(label) || [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const read = text => inUnit(readNumber(text, opts), unit);
  if (new Set(filled.map(read).filter(v => v != null)).size < 2) return null;
  return { unit, read };
}

// ---- bands --------------------------------------------------------------------------------------------------------------------------
const sig2 = x => (x === 0 ? 0 : Number(x.toPrecision(2)));
const fmt = x => String(Number(x.toFixed(2)));
/**
 * Up to `k` bands over numbers, cut at their quantiles rounded to two significant figures, so a skewed field (2 to 104 weeks, 1 to 160
 * patients) keeps studies in every band. [{ lo, hi, label }] in order; a band holds lo ≤ v < hi ("13 to under 26"), the first and the last
 * open ("Under 6", "26 or more"); a band of one value is named by it ("0 weeks"). One band when the numbers do not split.
 */
export function bandsOf(values, { k = 4, unit = '' } = {}) {
  const xs = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!xs.length) return [];
  const n = xs.length < 12 ? Math.min(k, 3) : k, min = xs[0];
  // the smallest value held by a band's share of the numbers (a washout of none, a sham from surgery) is a band of its own, the rest cut
  // at their quantiles
  const ties = xs.filter(v => v === min).length, rest = ties >= xs.length / n && ties < xs.length ? xs.slice(ties) : xs;
  const m = rest === xs ? n : n - 1, q = p => rest[Math.min(rest.length - 1, Math.floor(p * rest.length))];
  const edges = [...new Set([...(rest === xs ? [] : [sig2(rest[0])]), ...Array.from({ length: m - 1 }, (_, i) => sig2(q((i + 1) / m)))])]
    .filter(e => e > min && e <= xs[xs.length - 1]).sort((a, b) => a - b);
  const u = unit === '%' ? '%' : unit ? ` ${unit}s` : '';
  if (!edges.length) return [{ lo: -Infinity, hi: Infinity, label: xs[0] === xs[xs.length - 1] ? `${fmt(xs[0])}${u}` : `${fmt(xs[0])} to ${fmt(xs[xs.length - 1])}${u}` }];
  const cuts = [-Infinity, ...edges, Infinity];
  return cuts.slice(0, -1).map((lo, i) => {
    const hi = cuts[i + 1], held = xs.filter(v => v >= lo && v < hi);
    // a band whose numbers are all one value is named by it ("0 weeks": a washout of none)
    const label = held.length && held[0] === held[held.length - 1] ? `${fmt(held[0])}${u}` : lo === -Infinity ? `Under ${fmt(hi)}${u}` : hi === Infinity ? `${fmt(lo)}${u} or more` : `${fmt(lo)} to under ${fmt(hi)}${u}`;
    return { lo, hi, label };
  });
}
/** The band a number falls in, or null. */
export const bandOf = (bands, v) => (v == null || !Number.isFinite(v) ? null : bands.find(b => v >= b.lo && v < b.hi) || null);
