// Filters over the included studies by what they are (plan §4.15j, "Filters"; the owner, 18 Nov 2026: by sham type, intervention type,
// paper source, scale, and indication group and subgroup). Pure: the summary page's viewer, the app's Studies and the query read it.
//
// A field's key is what its values hold, read by lib/prose-values.mjs (plan §4.15j, "Keys read from prose"; the owner, 18 Nov 2026: "keys
// in general are plain text and not analyzed like '14 months bla bla'"): a number field (most values open with a number: "87 (100
// enrolled; …)", "14 months", "None") reads each value's one number in the field's unit, and filters by bands of it; any other field is a
// level field when its values, each without its gloss ("Ablation (focused ultrasound …)" is "Ablation"; "Yes (results only in …)" is
// "Yes"), a value naming two ("Epilepsy; Pain") in both, group the studies: 2 to MAX_LEVELS levels, held by at least a third of the
// studies, repeating (no more than four, or half as many levels as studies hold it). A yes / no field is a key (it was not before 18 Nov).
// A field is a key by what it holds, never by its name, so a field a project adds is a filter as soon as it is filled.
import { numberKey, bandsOf, bandOf, labelUnit } from './prose-values.mjs';

export const MAX_LEVELS = 12;
const EMPTY = /^(nr|na|n\/a|not reported|not applicable|none reported|unclear|-|–|—)?$/i;

/** A value's levels: the text without its gloss in brackets, split where it names two; empty and not-reported values hold none. */
export function levelsOf(text) {
  let t = String(text ?? ''), was;
  do { was = t; t = t.replace(/\s*[([][^()[\]]*[)\]]/g, ''); } while (t !== was);   // innermost brackets first, so a gloss may hold one
  t = t.replace(/\s*[([].*$/, '').trim();                                          // and a gloss cut short
  return [...new Set(t.split(/\s*[;+]\s*/).map(x => x.replace(/[.,:]+$/, '').trim()).filter(x => x && !EMPTY.test(x)))];
}

/** A value field's parts: its column, outcome entry and arm ("t.out_end_mean~e2@arm1"). */
const partsOf = field => { const m = /^(?:[\w-]+\.)?([^~@.]+)(?:~([^@]+))?(?:@(arm\d+))?$/.exec(String(field || '')) || []; return { col: m[1] || '', entry: m[2] || '', arm: m[3] || '' }; };

/**
 * A field's key from its studies' values `cells` [{ id, text }] among `total` studies: { kind: 'number', unit, read(text) → number | null },
 * { kind: 'level', levels(text) → [level] } or null (free text: an indication of 104 values, a title).
 */
export function keyOf(label, cells, { total = cells.length, max = MAX_LEVELS } = {}) {
  const nk = numberKey(cells.map(c => c.text), { label });
  let code = false;
  if (nk) {
    // a study's number (1 to 107, one each) names the study; it measures nothing
    const vs = cells.map(c => nk.read(c.text)).filter(v => v != null);
    const run = vs.length >= 5 && vs.every(Number.isInteger) && new Set(vs).size === vs.length && Math.max(...vs) - Math.min(...vs) + 1 <= 1.5 * vs.length;
    // a field of a few whole numbers and nothing else (the manuscript table a study is in: 1, 2 or 3) is a code: its levels, below
    code = new Set(vs).size <= 4 && cells.every(c => /^\s*\d+\s*$/.test(String(c.text ?? '')) || !String(c.text ?? '').trim());
    if (run) return null;
    if (!code) return { kind: 'number', unit: nk.unit, read: nk.read };
  }
  const of = new Map();
  for (const c of cells) { const ls = levelsOf(c.text); if (!ls.length) continue; const held = of.get(c.id) || of.set(c.id, new Set()).get(c.id); for (const l of ls) held.add(l); }
  const levels = new Set([...of.values()].flatMap(x => [...x])), n = of.size;
  if (levels.size < 2 || levels.size > max || n < Math.max(2, total / 3) || levels.size > Math.max(4, n / 2)) return null;
  if (!code && [...levels].filter(l => /^[<>≤≥~]?\s*[−-]?\d/.test(l)).length > levels.size / 2) return null;
  return { kind: 'level', levels: levelsOf };
}

/** A key's name beside its field's (the query and Make a chart): "Washout, weeks", "Age, years", "Randomized (n), number", "Design, level". */
export function keyLabel(label, key) {
  if (key.kind === 'level') return `${label}, level`;
  return `${label}, ${key.unit && key.unit !== '%' && !labelUnit(label) ? `${key.unit}s` : 'number'}`;
}

const capital = t => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * The keys of the studies' own fields. `studies`: [{ id, rows: [{ field, label, text }] }]; `skip`: columns a caller reads otherwise.
 * Returns [{ col, label, kind, unit?, of: Map(studyId → number) for a number, Map(studyId → Set(level)) for a level }], in field order. A
 * number field that reads the same numbers as an earlier one (a count kept beside the text it was read from) is left out.
 */
export function studyKeys(studies, { skip = [], max = MAX_LEVELS } = {}) {
  const cols = new Map();
  for (const s of studies) for (const r of s.rows || []) {
    const p = partsOf(r.field); if (!p.col || p.entry || p.arm || skip.includes(p.col)) continue;
    const c = cols.get(p.col) || cols.set(p.col, { label: capital(String(r.label || p.col).replace(/\s*\(arm \d+\)$/, '')), cells: [] }).get(p.col);
    if (!c.cells.some(x => x.id === s.id)) c.cells.push({ id: s.id, text: r.text });
  }
  const out = [];
  for (const [col, c] of cols) {
    const key = keyOf(c.label, c.cells, { total: studies.length, max }); if (!key) continue;
    if (key.kind === 'number') {
      const of = new Map(c.cells.map(x => [x.id, key.read(x.text)]).filter(([, v]) => v != null));
      // a twin made by hand ("Age, value (years)" beside "Age") is one key, named by the shorter label, the field's own
      const twin = out.find(o => o.kind === 'number' && sameNumbers(o.of, of));
      if (twin) { if (c.label.length < twin.label.length) twin.label = c.label; (twin.cols ||= [twin.col]).push(col); continue; }
      out.push({ col, label: c.label, kind: 'number', unit: key.unit, of });
    } else {
      const of = new Map(c.cells.map(x => [x.id, new Set(levelsOf(x.text))]).filter(([, v]) => v.size));
      out.push({ col, label: c.label, kind: 'level', of });
    }
  }
  return out;
}
// two fields read the same numbers: equal wherever both hold one, and held by the same studies but two
function sameNumbers(a, b) {
  let both = 0;
  for (const [id, v] of b) if (a.has(id)) { both++; if (a.get(id) !== v) return false; }
  return both >= Math.max(a.size, b.size) - 2;
}

/**
 * The facets the studies' own values make: a level field's levels, a number field's bands (in order, each "13 to under 26 weeks").
 * Returns [{ key: 'f:<column>', label, of: Map(studyId → Set(level)), order? }], in the order the fields first appear.
 */
export function fieldFacets(studies, opts = {}) {
  return codedOnce(studyKeys(studies, opts)).map(k => {
    const cols = k.cols || [k.col];
    if (k.kind === 'level') return { key: `f:${k.col}`, label: k.label, of: k.of, cols };
    const bands = bandsOf([...k.of.values()], { unit: k.unit });
    if (bands.length < 2) return null;
    return { key: `f:${k.col}`, label: k.label, of: new Map([...k.of].map(([id, v]) => [id, new Set([bandOf(bands, v).label])])), order: bands.map(b => b.label), cols };
  }).filter(Boolean);
}

/**
 * A field and its coded companion ("Sham type" and "Sham type (coded)", `sham_type` and `sham_code`) are one filter (the owner, 18 Nov
 * 2026): the code's levels, under the field's name, in the field's place; a field of numbers keeps its bands (they hold more than a code of
 * two levels: "0 weeks" is "No washout"), and the code goes; a code whose field is no key (a free-text Procedure) takes the field's name.
 * Paired by label ("X (coded)" codes "X"), so a project's own coded fields pair as soon as they are named so.
 */
export function codedOnce(keys) {
  const baseOf = k => /^(.*\S)\s*\(coded\)$/i.exec(k.label)?.[1] || '';
  const out = keys.filter(k => !baseOf(k)).map(k => ({ ...k }));
  for (const c of keys.filter(baseOf)) {
    const name = baseOf(c), at = out.findIndex(k => k.label.toLowerCase() === name.toLowerCase());
    const cols = [...(c.cols || [c.col])];
    if (at < 0) { out.push({ ...c, label: name, cols }); continue; }
    const base = out[at];
    if (base.kind === 'number') { (base.cols ||= [base.col]).push(...cols); continue; }
    out[at] = { ...c, label: base.label, cols: [...(base.cols || [base.col]), ...cols] };
  }
  return out;
}

/** Where a record came from, in PRISMA 2020's words: a database, a register, citation searching, or other methods. */
export function sourceGroup(source) {
  const s = String(source || '').trim();
  if (!s) return '';
  if (/citation|snowball|reference list|forward|backward/i.test(s)) return 'Citation searching';
  if (/clinicaltrials|regist|ictrp|isrctn|chictr|euctr|ctis|anzctr|drks|jrct|ctri/i.test(s)) return 'Registers';
  if (/pubmed|medline|embase|scopus|web ?of ?science|wos|europe ?pmc|cochrane|central|psycinfo|cinahl|lilacs|openalex|google scholar|ieee|biorxiv|medrxiv|semantic scholar|ovid/i.test(s)) return 'Databases';
  return 'Other methods';
}

/** The sources a record was found in: its import source, its database and every database a merge kept (`databases`). */
export const recordSources = p => [p?.source, p?.database, ...(Array.isArray(p?.databases) ? p.databases : [])].map(x => String(x || '').trim()).filter(Boolean);

/**
 * The filter over facets: `facets` [{ key, of: Map(id → Set) }], `chosen` { key: level }. `passes(id, skip)` holds when the study holds every
 * level chosen (but the one under `skip`); `choices(key, ids)` counts each level among the studies the other filters leave, a chosen level
 * kept at 0 so the select still shows it; a number field's bands in their order.
 */
export function facetFilter(facets, chosen = {}) {
  const byKey = new Map(facets.map(f => [f.key, f]));
  const on = Object.entries(chosen).filter(([k, v]) => v && byKey.has(k));
  const passes = (id, skip = '') => on.every(([k, v]) => k === skip || !!byKey.get(k).of.get(id)?.has(v));
  const choices = (key, ids) => {
    const n = new Map(), f = byKey.get(key);
    for (const id of ids) if (passes(id, key)) for (const l of f?.of.get(id) || []) n.set(l, (n.get(l) || 0) + 1);
    if (chosen[key] && !n.has(chosen[key])) n.set(chosen[key], 0);
    const order = f?.order, rank = l => order.indexOf(l);
    return [...n].sort((a, b) => (order ? rank(a[0]) - rank(b[0]) : b[1] - a[1] || a[0].localeCompare(b[0]))).map(([level, count]) => ({ level, count }));
  };
  return { active: on.length, passes, choices };
}
