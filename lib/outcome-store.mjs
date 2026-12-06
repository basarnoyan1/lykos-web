// Outcome rows as stored data (plan G3, G3a; amended 2026-11-07) and the categories a table's fields fall in.
//
// A table keeps a study's outcomes as entries, not as numbered column groups. An entry is one outcome of one study (its instrument, coded to
// the instrument list, and the time point it was measured at); its statistics are values in s.values under the statistic's column and the
// entry: `paper:table.out_change_sd~o1@arm2` is the change SD of entry o1 for arm 2. The column is the statistic ("Change SD"), so a column
// means the same thing in every study; the entry says which outcome. A value keeps its column as `field_id` and names its `entry`, as an
// arm's value names its `arm` (lib/arms.mjs). An entry's id is a handle, never shown: an entry is named by its instrument and time.
//
//   t.outcomeRows = { version: 1, entries: { [paperId]: [{ id, from? }] }, decisions: [...] }
//
// The long view (outcomeLong) reads one row per study × arm × entry × time point (baseline, end, change), each statistic with its state:
// reported, not reported (NR: availability, never a value), derived (with its derivation) or empty. Pure: no store.
import { fieldProperty } from './extraction-properties.mjs';
import { instrumentOf, INSTRUMENTS_VOCAB } from './instruments.mjs';
import { lib_outcome_ids$ENTRY_SEP as ENTRY_SEP, lib_outcome_ids$splitEntry as splitEntry } from "../boot.mjs";
import { lib_cells$valueOf as valueOf, lib_cells$hasCell as hasCell, lib_cells$isCellDerived as isCellDerived } from "../boot.mjs";
export { ENTRY_SEP, splitEntry };   // the shell reads these without the instrument list (lib/outcome-ids.mjs)

export const OUTCOME_VERSION = 1;
export const OUTCOME_PREFIX = 'out_';
export const POINTS = Object.freeze(['baseline', 'end', 'change']);
const POINT_WORD = { baseline: 'Baseline', end: 'End', change: 'Change' };
// the statistics a time point holds, in reading order; responders and percent change belong to the change
const STAT_DEFS = [['n', 'n', 'integer'], ['mean', 'mean', 'number'], ['sd', 'SD', 'number'], ['se', 'SE', 'number'], ['ci', '95% CI', 'text'],
  ['median', 'median', 'number'], ['iqr', 'IQR', 'text'], ['range', 'range', 'text']];
export const STATS = Object.freeze([...STAT_DEFS.map(d => d[0]), 'responders', 'percent_change']);
const STAT_WORD = Object.fromEntries([...STAT_DEFS.map(d => [d[0], d[1]]), ['responders', 'responders'], ['percent_change', 'percent change']]);
/** What an entry says about itself: its instrument, the outcome as the paper words it, who rated it, which way is better and when. */
export const DESCRIPTORS = Object.freeze([
  { key: 'instrument', label: 'Instrument', type: 'category', vocabulary: INSTRUMENTS_VOCAB },
  { key: 'outcome', label: 'Outcome as reported', type: 'text' },
  { key: 'rater', label: 'Rater', type: 'text' },
  { key: 'direction', label: 'Direction', type: 'text' },
  { key: 'time', label: 'Time point', type: 'text' },
  { key: 'baseline_timing', label: 'Baseline timing', type: 'text' },
  { key: 'dispersion', label: 'Dispersion as reported', type: 'text' },
  { key: 'source', label: 'Where reported', type: 'text' },
]);
/** Every outcome column a table may hold: the descriptors, then each time point's statistics. */
export const OUTCOME_COLUMNS = Object.freeze([
  ...DESCRIPTORS.map(d => ({ ...d, descriptor: true })),
  ...POINTS.flatMap(p => STAT_DEFS.map(([stat, word, type]) => ({ key: `${p}_${stat}`, label: `${POINT_WORD[p]} ${word}`, type, point: p, stat }))),
  { key: 'responders', label: 'Responders', type: 'text', point: 'change', stat: 'responders' },
  { key: 'percent_change', label: 'Percent change', type: 'number', point: 'change', stat: 'percent_change' },
]);
const BY_KEY = new Map(OUTCOME_COLUMNS.map(c => [c.key, c]));
export const outcomeColumnDef = key => BY_KEY.get(key) || null;

/** The id of a table's outcome column ("t.out_change_sd"). */
export const outcomeColumnId = (tableId, key) => `${tableId}.${OUTCOME_PREFIX}${key}`;
/** The key of an outcome column's id, or null when the id is not one: "t.out_change_sd" → "change_sd". */
export function outcomeKeyOf(columnId) {
  const id = String(columnId || ''), at = id.indexOf(`.${OUTCOME_PREFIX}`);
  return at < 0 ? null : id.slice(at + 1 + OUTCOME_PREFIX.length);
}
/** A value's key for an entry's statistic: "paper:column~entry" or "paper:column~entry@arm". */
export const entryKey = (paperId, columnId, entry, arm = null) => `${paperId}:${columnId}${ENTRY_SEP}${entry}${arm ? `@${arm}` : ''}`;

/** The table's outcome columns, in the catalogue's order. */
export const outcomeColumnsOf = t => (t?.columns || []).filter(c => c.group === 'outcome');
export const hasOutcomeRows = t => !!t?.outcomeRows && typeof t.outcomeRows === 'object';
/**
 * Whether a column of `t` holds outcome-entry values: one grouped 'outcome', or, in a table with outcome rows, an out_… column split from
 * one that is (its id is the outcome column's and a suffix: out_change_iqr_low of out_change_iqr, out_rater_code of out_rater). 27 Nov
 * 2026: 23 such Sham columns had no group, and Extraction's Progress counted about 1,740 empty study cells for them. An out_… column with
 * no outcome column above it stays a field of its own (Extraction pages its parts as a family).
 */
export const isOutcomeColumn = (t, c) => c?.group === 'outcome'
  || (hasOutcomeRows(t) && !!outcomeKeyOf(c?.id) && (t.columns || []).some(p => p.group === 'outcome' && String(c.id).startsWith(`${p.id}_`)));
/** A study's entries in the table: [{ id, from? }]. */
export const entriesOf = (t, paperId) => (Array.isArray(t?.outcomeRows?.entries?.[paperId]) ? t.outcomeRows.entries[paperId] : []);
/** A free entry id for a study: o1, o2, … (an id is a handle; an entry is named by its instrument and time). */
export function nextEntryId(t, paperId) {
  const used = new Set(entriesOf(t, paperId).map(e => e.id));
  for (let k = 1; ; k++) if (!used.has(`o${k}`)) return `o${k}`;
}
/** A column definition for the table, from the catalogue: { id, label, type, group: 'outcome', category: 'outcomes', … }. */
export function outcomeColumn(tableId, key) {
  const d = outcomeColumnDef(key) || { key, label: key.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), type: 'text', descriptor: true };
  return { id: outcomeColumnId(tableId, key), label: d.label, type: d.type, ...(d.vocabulary ? { vocabulary: d.vocabulary, options: [] } : {}),
    group: 'outcome', category: 'outcomes', ...(d.point ? { point: d.point, stat: d.stat } : {}), guidance: '', examples: '', why: '' };
}
/** The table with an empty outcome-row store, for a reducer to fill. */
export function ensureOutcomeRows(t) {
  if (!hasOutcomeRows(t)) t.outcomeRows = { version: OUTCOME_VERSION, entries: {} };
  t.outcomeRows.entries ||= {};
  return t.outcomeRows;
}

/**
 * A value's state: 'reported', 'nr' (not reported), 'derived' (computed from what the source states, with its derivation) or 'empty'. `v` is
 * valueOf's answer (lib/cells.mjs), `derived` its cell's isCellDerived.
 */
export function stateOf(v, { derived = false } = {}) {
  if (!v) return 'empty';
  if (v.availability === 'not_found') return 'nr';
  if (derived) return 'derived';
  return String(v.reported ?? '').trim() || v.value != null ? 'reported' : 'empty';
}
const textOf = v => String(v?.reported ?? '').trim();
// the cell of an entry's column in an arm, else (for an arm) the entry's study-level cell; null when neither is held. An entry without an id
// names no cell (an empty outcome after "~", lib/cells.mjs).
function entryCell(s, pid, column, entry, arm) {
  if (!entry) return null;
  const r = { study: pid, column, outcome: entry, arm };
  if (hasCell(s, r)) return r;
  const study = arm ? { ...r, arm: null } : null;
  return study && hasCell(s, study) ? study : null;
}
const cellState = (s, r) => (r ? stateOf(valueOf(s, r), { derived: isCellDerived(s, r) }) : 'empty');

/**
 * The long view: one row per study × arm × entry × time point. { paper_id, arm, entry, point, instrument, instrument_label, domain, higher,
 * outcome, time, stats: { mean: { state, text, value, key } … } } for every statistic of the point that the table holds a column for. An
 * entry's descriptor is its arm's value, else the entry's study-level value. `studies` limits the papers (default: every study with entries).
 */
export function outcomeLong(s, t, { studies = null } = {}) {
  if (!hasOutcomeRows(t)) return [];
  const cols = outcomeColumnsOf(t), out = [];
  const statCols = POINTS.map(p => [p, cols.filter(c => c.point === p)]);
  const pids = studies ? studies.filter(p => entriesOf(t, p).length) : Object.keys(t.outcomeRows.entries || {}).sort();
  for (const pid of pids) {
    const arms = Array.isArray(t.arms?.[pid]) && t.arms[pid].length ? t.arms[pid].map(a => a.id) : [null];
    for (const e of entriesOf(t, pid).filter(x => !x.none)) for (const arm of arms) {
      const at = col => { const r = entryCell(s, pid, outcomeColumnId(t.id, col), e.id, arm); return r ? valueOf(s, r) : undefined; };
      const iv = at('instrument'), code = iv?.availability !== 'not_found' && typeof iv?.value === 'string' && iv.value ? iv.value : null;
      const ins = code ? instrumentOf(s, code) : null;
      for (const [point, pc] of statCols) {
        const stats = {};
        for (const c of pc) {
          const key = entryKey(pid, c.id, e.id, arm), r = e.id ? { study: pid, column: c.id, outcome: e.id, arm } : null, v = r ? valueOf(s, r) : undefined;
          stats[c.stat] = { state: v ? cellState(s, r) : 'empty', text: textOf(v), value: v?.value ?? null, key };
        }
        if (!pc.length) continue;
        out.push({ paper_id: pid, arm, entry: e.id, point, instrument: code, instrument_label: ins?.label ?? null, domain: ins?.domain || null, higher: ins?.higher ?? null,
          outcome: textOf(at('outcome')), time: point === 'baseline' ? textOf(at('baseline_timing')) : textOf(at('time')), stats });
      }
    }
  }
  return out;
}

/**
 * Coverage per instrument, for the summaries: [{ instrument, label, studies, points: [{ point, stats: [{ stat, label, reported, nr, derived, empty, studies }] }] }],
 * `studies` listing each state's studies with the cell that holds the state ({ reported: [{ paperId, key }], derived, nr, empty }),
 * most studied first, uncoded outcomes last under instrument null. A study counts once per instrument × statistic: reported when any of its
 * arms or entries of that instrument reports it, else derived, else not reported, else empty.
 */
export function instrumentCoverage(s, t, { studies = null } = {}) {
  const rows = outcomeLong(s, t, { studies }), rank = { reported: 3, derived: 2, nr: 1, empty: 0 };
  const by = new Map();
  for (const r of rows) {
    const k = r.instrument || '';
    if (!by.has(k)) by.set(k, { instrument: r.instrument, label: r.instrument_label || (r.instrument ? r.instrument : 'Not coded'), studies: new Set(), cells: new Map() });
    const g = by.get(k); g.studies.add(r.paper_id);
    const where = [r.time, (t?.arms?.[r.paper_id] || []).find(a => a.id === r.arm)?.label].filter(Boolean).join('; ');
    for (const [stat, x] of Object.entries(r.stats)) {
      // a study's best state of the statistic and its cell, and each of its cells with its state and place: a count lists them
      const ck = `${r.point}|${stat}`, m = g.cells.get(ck) || new Map(), was = m.get(r.paper_id) || { state: 'empty', key: x.key, cells: [] };
      const now = rank[x.state] > rank[was.state] ? { state: x.state, key: x.key, cells: was.cells } : was;
      if (x.key) now.cells.push({ key: x.key, state: x.state, where });
      m.set(r.paper_id, now);
      g.cells.set(ck, m);
    }
  }
  const cols = outcomeColumnsOf(t);
  return [...by.values()].sort((a, b) => (a.instrument === null) - (b.instrument === null) || b.studies.size - a.studies.size || a.label.localeCompare(b.label)).map(g => ({
    instrument: g.instrument, label: g.label, studies: g.studies.size,
    points: POINTS.map(point => ({ point, label: POINT_WORD[point], stats: cols.filter(c => c.point === point).map(c => {
      const m = g.cells.get(`${point}|${c.stat}`) || new Map(), n = { reported: 0, derived: 0, nr: 0, empty: 0 }, studies = { reported: [], derived: [], nr: [], empty: [] };
      for (const [paperId, st] of m) { n[st.state]++; studies[st.state].push({ paperId, key: st.key, cells: st.cells }); }
      n.empty += g.studies.size - m.size;
      return { stat: c.stat, label: c.label, word: STAT_WORD[c.stat], ...n, studies };
    }) })).filter(p => p.stats.length) }));
}

/**
 * instrumentCoverage's counts alone, in its order and shape but without each state's studies and cells: [{ instrument, label, studies,
 * points: [{ point, label, stats: [{ stat, label, word, reported, derived, nr, empty }] }] }]. Extraction's Progress reads only these, once
 * per project version; the whole coverage built a row, a place and a cell list per study × arm × entry × point (Sham: 40 of its 95 ms).
 */
export function instrumentCounts(s, t, { studies = null } = {}) {
  if (!hasOutcomeRows(t)) return [];
  const cols = outcomeColumnsOf(t);
  const points = POINTS.map(point => ({
    point, columns: cols.filter(c => c.point === point).map(column => ({ column, key: `${point}|${column.stat}` })),
  })).filter(p => p.columns.length);
  if (!points.length) return [];
  const columns = points.flatMap(p => p.columns);
  const rank = { reported: 3, derived: 2, nr: 1, empty: 0 };
  const pids = studies || Object.keys(t.outcomeRows.entries || {}).sort();
  const by = new Map(), insCol = outcomeColumnId(t.id, 'instrument');
  for (const pid of pids) {
    const entries = entriesOf(t, pid);
    if (!entries.length) continue;
    const arms = Array.isArray(t.arms?.[pid]) && t.arms[pid].length ? t.arms[pid].map(a => a.id) : [null];
    for (const e of entries) {
      if (e.none) continue;
      for (const arm of arms) {
        const ir = entryCell(s, pid, insCol, e.id, arm), iv = ir ? valueOf(s, ir) : undefined;
        const code = iv?.availability !== 'not_found' && typeof iv?.value === 'string' && iv.value ? iv.value : null;
        let g = by.get(code);
        if (!g) by.set(code, (g = { instrument: code, label: (code ? instrumentOf(s, code)?.label : null) || (code || 'Not coded'), studies: new Map() }));
        // Each study contributes its strongest state across every arm and entry of this instrument.
        let best = g.studies.get(pid);
        if (!best) g.studies.set(pid, best = Object.create(null));
        for (const { column, key } of columns) {
          if (best[key] === 'reported') continue;
          const r = e.id ? { study: pid, column: column.id, outcome: e.id, arm } : null;
          if (!r || !hasCell(s, r)) continue;
          const state = cellState(s, r);
          if (rank[state] > rank[best[key] || 'empty']) best[key] = state;
        }
      }
    }
  }
  return [...by.values()].sort((a, b) => (a.instrument === null) - (b.instrument === null) || b.studies.size - a.studies.size || a.label.localeCompare(b.label)).map(g => ({
    instrument: g.instrument, label: g.label, studies: g.studies.size,
    points: points.map(({ point, columns }) => ({ point, label: POINT_WORD[point], stats: columns.map(({ column, key }) => {
      const n = { reported: 0, derived: 0, nr: 0, empty: 0 };
      for (const best of g.studies.values()) n[best[key] || 'empty']++;
      return { stat: column.stat, label: column.label, word: STAT_WORD[column.stat], ...n };
    }) })),
  }));
}

// ---- categories --------------------------------------------------------------------------------------------------------------------
/** The categories a table's fields fall in, in the order the views show them. */
export const CATEGORIES = Object.freeze([
  { id: 'study', label: 'Study and design' }, { id: 'population', label: 'Population' }, { id: 'intervention', label: 'Intervention' },
  { id: 'outcomes', label: 'Outcomes' }, { id: 'rob', label: 'Risk of bias' }, { id: 'notes', label: 'Notes' }]);
const CATEGORY_IDS = new Set(CATEGORIES.map(c => c.id));
/** A category's heading over the columns it holds: Intervention names a sham procedure only when one of its columns does. */
export function categoryLabel(category, columns = []) {
  if (category?.id === 'intervention' && (columns || []).some(c => /\bsham\b/i.test(String(c?.label || '')))) return 'Intervention or sham procedure';
  return category?.label || '';
}
// read from the label, first match wins; a column's own `category` overrides these
const CATEGORY_RULES = [
  ['notes', /\b(notes?|comments?|remarks?|source|sources|where reported)\b/i],
  ['rob', /\b(blind\w*|bias|conceal\w*|allocation|attrition|masking|masked)\b/i],
  ['outcomes', /\b(outcomes?|endpoints?|adverse|responders?|response|complications?|mortality|survival|effect|instrument|scale)\b/i],
  ['population', /\b(randomi[sz]ed|enrolled|indications?|diagnos\w*|age|female|male|sex|patients?|participants?|population|disease|conditions?|severity|bmi|comorbid\w*)\b/i],
  ['intervention', /\b(procedures?|interventions?|sham|device|stimulation|dose|surgery|surgical|implant\w*|treatment|arms?|control|comparator|washout|target|drug)\b/i],
];
/** The category of a column: its own `category`, an outcome column's 'outcomes', else read from its label; 'study' when nothing matches. */
export function categoryOf(column) {
  if (column?.category && CATEGORY_IDS.has(column.category)) return column.category;
  if (column?.group === 'outcome' || (column && fieldProperty(column)?.outcome)) return 'outcomes';
  const label = String(column?.label || '');
  for (const [id, re] of CATEGORY_RULES) if (re.test(label)) return id;
  return 'study';
}
/** Columns grouped by category in the categories' order: [{ id, label, columns }], empty categories left out. */
export function byCategory(columns) {
  const m = new Map(CATEGORIES.map(c => [c.id, []]));
  for (const c of columns || []) m.get(categoryOf(c)).push(c);
  return CATEGORIES.map(c => ({ ...c, columns: m.get(c.id) })).filter(c => c.columns.length);
}
/** An entry's readable name: its instrument's label, else the outcome as reported, with the time point ("HAM-D17, 12 weeks"). */
export function entryName(s, t, paperId, entry, arm = null) {
  const a = arm || t?.arms?.[paperId]?.[0]?.id || null;
  const get = k => valueOf(s, { study: paperId, column: outcomeColumnId(t.id, k), outcome: entry, arm: a }) ?? valueOf(s, { study: paperId, column: outcomeColumnId(t.id, k), outcome: entry });
  const said = v => String(v?.reported ?? '').trim();
  const iv = get('instrument'), code = iv?.availability !== 'not_found' && typeof iv?.value === 'string' ? iv.value : '';
  const name = (code && (instrumentOf(s, code)?.label || code)) || said(get('outcome')).replace(/\s*\(.*$/, '') || 'Outcome';
  const time = said(get('time')).replace(/\s*\(.*$/, '');
  return time && !/^NR$/i.test(time) ? `${name}, ${time}` : name;
}
