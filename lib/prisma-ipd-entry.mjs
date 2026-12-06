// A PRISMA-IPD review's counts as stored (plan §3.K, §PRISMA-IPD): which counts exist, the named other sources, the source each
// reported count was read from, and the one writer the change file (set_prisma_ipd) and the pages use. Kept apart from
// lib/prisma-ipd.mjs, which draws, so a writer does not load the drawing.
//
// A review's PRISMA-IPD record (s.prismaIpd, or a further review's prismaIpd, lib/reviews.mjs) holds:
//   <count id>: a whole number entered over (or instead of) what the project counts, one of IPD_FIELDS;
//   other_sources: [{ name, kind, n, record? }] the other sources identified studies came from (a review's reference list, a
//     website), each with its count; identified_other is their sum unless a count is entered for it;
//   sources: { <count id> | other_sources: { file, locator, kind, quote?, sha256? } } where a reported count was read: the file in
//     the project folder, the place in it ("Supplementary Figure S1"), whether it is a figure, a table or text, and the words read;
//   rules: the exclusion-reason patterns (lib/prisma-ipd.mjs rulesOf).
// 5 Dec 2026: a review's Supplementary Figure S1 pools 519 database records and 275 from four reviews' reference
// lists into one "after duplicates removed" box; those four counts and where they were read had no place but a note.
import { reviewOf, reviewKey, setReviewKey } from './reviews.mjs';
import { lib_text$baseName as baseName } from "../boot.mjs";
import { lib_dates$plural as plural } from "../boot.mjs";

/** Counts each field means, in the diagram's order, with the label the box carries. */
export const IPD_FIELDS = [
  { id: 'identified_db', label: 'Studies identified through database searching', phase: 'Identification' },
  { id: 'identified_other', label: 'Additional studies identified through other sources', phase: 'Identification' },
  { id: 'after_duplicates', label: 'Studies after duplicates removed', phase: 'Identification' },
  { id: 'screened', label: 'Studies screened for eligibility', phase: 'Screening' },
  { id: 'excluded', label: 'Studies excluded', phase: 'Screening' },
  { id: 'sought', label: 'Studies for which IPD were sought', phase: 'Eligibility' },
  { id: 'not_sought', label: 'Eligible studies for which IPD were not sought', phase: 'Eligibility' },
  { id: 'provided_studies', label: 'Studies for which IPD were provided', phase: 'Obtaining data' },
  { id: 'provided_participants', label: 'Participants for whom data were provided', phase: 'Obtaining data' },
  { id: 'no_data_participants', label: 'Participants for whom no data were provided', phase: 'Obtaining data' },
  { id: 'notprovided_studies', label: 'Studies for which IPD were not provided', phase: 'Obtaining data' },
  { id: 'notprovided_participants', label: 'Participants in studies for which IPD were not provided', phase: 'Obtaining data' },
  { id: 'aggregate_studies', label: 'Studies for which aggregate data were available', phase: 'Obtaining data' },
  { id: 'aggregate_participants', label: 'Participants in studies with aggregate data', phase: 'Obtaining data' },
  { id: 'analysed_studies', label: 'IPD: studies included in analysis', phase: 'Analyzed data' },
  { id: 'analysed_participants', label: 'IPD: participants included in analysis', phase: 'Analyzed data' },
  { id: 'excluded_participants', label: 'IPD: participants excluded', phase: 'Analyzed data' },
  { id: 'agg_analysed_studies', label: 'Aggregate data: studies included in analysis', phase: 'Analyzed data' },
  { id: 'agg_analysed_participants', label: 'Aggregate data: participants included in analysis', phase: 'Analyzed data' },
];
export const IPD_COUNT_IDS = new Set(IPD_FIELDS.map(f => f.id));
/** The kinds of other source, as PRISMA names its other methods (lib/prisma-counts.mjs OTHER_METHODS). */
export const OTHER_KINDS = { citation: 'Reference list or citation search', website: 'Website', organisation: 'Organisation', other: 'Other source' };
/** Where in a file a reported count was read. */
export const PLACE_KINDS = { figure: 'Figure', table: 'Table', text: 'Text' };

const blank = v => v === '' || v == null;
/** The counts entered for a review, by count id: only IPD_FIELDS ids holding a number (rules, sources and the source list are not counts). */
export const enteredCounts = rec => Object.fromEntries(Object.entries(rec || {}).filter(([k, v]) => IPD_COUNT_IDS.has(k) && !blank(v) && Number.isFinite(Number(v))));
/** The named other sources, as stored. */
export const otherSources = rec => (Array.isArray(rec?.other_sources) ? rec.other_sources : []).filter(x => x && x.name && Number.isFinite(Number(x.n)));
/** Where a reported count (or the source list) was read, or null. */
export const sourceOf = (rec, id) => rec?.sources?.[id] || null;
/** The source as one line: "Supplementary_v23.docx, Supplementary Figure S1 (figure)". */
export const sourceLine = src => src ? `${baseName(String(src.file))}, ${src.locator}${src.kind ? ` (${PLACE_KINDS[src.kind]?.toLowerCase() || src.kind})` : ''}` : '';

const whole = (what, v) => {
  const t = String(v).replace(/[,\s]/g, '');
  if (!/^\d+$/.test(t)) throw new Error(`${what} is a whole number, not ${JSON.stringify(v)}`);
  return Number(t);
};
const capital = (what, t) => {
  const x = String(t ?? '').trim();
  if (!x) throw new Error(`${what} is required`);
  if (/^\p{Ll}/u.test(x)) throw new Error(`${what} starts with a capital letter: ${JSON.stringify(x)}`);
  return x;
};
function readSource(src) {
  if (src === null) return null;
  if (typeof src !== 'object') throw new Error('source is {file, locator, kind: figure | table | text, quote?, sha256?}');
  const file = String(src.file ?? '').trim();
  if (!file) throw new Error('source needs file: the file in the project folder the count was read from');
  if (/^\/|^[A-Za-z]:\\|\.\.(\/|\\)/.test(file)) throw new Error(`source file is a path inside the project folder, not ${JSON.stringify(file)}`);
  const kind = String(src.kind ?? '').trim();
  if (!PLACE_KINDS[kind]) throw new Error(`source kind is one of ${Object.keys(PLACE_KINDS).join(', ')}`);
  const out = { file, locator: capital('source locator (where in the file: "Supplementary Figure S1")', src.locator), kind };
  if (!blank(src.quote)) out.quote = String(src.quote).trim();
  if (!blank(src.sha256)) { if (!/^[0-9a-f]{64}$/i.test(String(src.sha256))) throw new Error('source sha256 is the file\'s 64-character hash'); out.sha256 = String(src.sha256).toLowerCase(); }
  return out;
}
function readOtherSources(list) {
  if (!Array.isArray(list)) throw new Error('other_sources is a list: [{name, kind, n, record?}]');
  const seen = new Set();
  return list.map((x, i) => {
    const name = capital(`other_sources[${i}].name`, x?.name);
    if (seen.has(name.toLowerCase())) throw new Error(`other_sources names ${JSON.stringify(name)} twice`);
    seen.add(name.toLowerCase());
    const kind = String(x?.kind ?? '').trim();
    if (!OTHER_KINDS[kind]) throw new Error(`other_sources[${i}].kind is one of ${Object.keys(OTHER_KINDS).join(', ')}`);
    return { name, kind, n: whole(`other_sources[${i}].n`, x?.n), ...(blank(x?.record) ? {} : { record: String(x.record).trim() }) };
  });
}

/**
 * Writes one count of a review's PRISMA-IPD flow into the project state `st` and says what it did. `c`: { review?, field: a count id or
 * "other_sources", value?: a whole number ("" or null clears it), sources?: the list for other_sources ([] clears it), source?: where it
 * was read ({file, locator, kind, quote?, sha256?}; null clears it), note?: why it differs from the project's own count }.
 * A record named by an other source must be a library record.
 */
export function setIpdCount(st, c) {
  const field = String(c.field ?? '').trim(), r = reviewOf(st, c.review || undefined);
  if (c.review && r.id !== c.review) throw new Error(`no review ${c.review}`);
  if (field !== 'other_sources' && !IPD_COUNT_IDS.has(field)) throw new Error(`field is other_sources or a PRISMA-IPD count: ${[...IPD_COUNT_IDS].join(', ')}`);
  const rec = { ...reviewKey(st, r.id, 'prismaIpd') }, notes = { ...reviewKey(st, r.id, 'prismaNotes') }, done = [];
  if (field === 'other_sources') {
    if ('value' in c) throw new Error('other_sources takes sources: [{name, kind, n}], not value');
    if ('sources' in c) {
      const list = readOtherSources(c.sources ?? []);
      const held = new Set((st.papers || []).map(p => p.id));
      for (const x of list) if (x.record && !held.has(x.record)) throw new Error(`other source ${x.name}: no library record ${x.record}`);
      if (list.length) rec.other_sources = list; else delete rec.other_sources;
      done.push(list.length ? `${plural(list.length, 'other source')}, ${plural(list.reduce((a, x) => a + x.n, 0), 'study', 'studies')}` : 'other sources cleared');
    }
  } else if ('value' in c) {
    if (blank(c.value)) { delete rec[field]; delete notes[`ipd:${field}`]; done.push('cleared'); }
    else { rec[field] = whole(field, c.value); done.push(`= ${rec[field]}`); }
  }
  if ('sources' in c && field !== 'other_sources') throw new Error('sources is for field other_sources');
  if ('source' in c) {
    const src = readSource(c.source), all = { ...(rec.sources || {}) };
    if (src) all[field] = src; else delete all[field];
    if (Object.keys(all).length) rec.sources = all; else delete rec.sources;
    done.push(src ? `read from ${sourceLine(src)}` : 'source cleared');
  }
  if ('note' in c && field !== 'other_sources') {
    const t = String(c.note ?? '').trim();
    if (t) notes[`ipd:${field}`] = t; else delete notes[`ipd:${field}`];
    done.push(t ? 'explained' : 'explanation cleared');
  }
  if (!done.length) throw new Error('set_prisma_ipd needs value, sources, source or note');
  setReviewKey(st, r.id, 'prismaIpd', rec);
  setReviewKey(st, r.id, 'prismaNotes', notes);
  return `PRISMA-IPD ${field}${r.main ? '' : ` (${r.name})`} ${done.join(', ')}`;
}
