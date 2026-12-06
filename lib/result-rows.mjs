// One shape for an analysis's results, whatever made them (docs/Datasets_as_queries_2026-11.md, part 2; work queue row 67, the owner's
// "tables are created from a general database", 22 Nov 2026). A result row:
//   { id, analysis, title, section, kind, set, group, term, measure, order, stats: { name: number }, texts: { name: text }, note, nums, reads, v2,
//     derived: the stats read from a printed text (an F and its df), not kept by the run itself; v2level: a v2 output's empty level }
// `stats` holds numbers at full precision under the names of STATS (one closed registry: label and printed decimals); `texts` keeps the
// printed texts a run kept ("0.34 (0.16 to 0.51)", "0.25 (2, 121)"), because the manuscript's number links bind them, and `nums` the
// numbers a row prints (lib/number-trace.mjs indexes them). A row's id is built from what it is (analysis|group, and its term when the
// analysis gives several rows at one level), so a run that emits one more row does not renumber the others; `v2` is the id a v2 run gave
// it when that differs (a counter: "MR|All#3"), and a run keeps the map as `aliases`.
// A run kept in the store (section analysisRuns, read on demand, store.mjs ON_DEMAND): what run.json v2 holds (lib/analysis-run.mjs),
// with `rows` for `outputs` and a `status` (registered, superseded). Pure and dependency-free: the change op put_run (lib/change-file.mjs)
// and the query source `results` (lib/results-source.mjs) read it.

export const RUN_KIND = 'lykos-run';
export const STORE_RUN_V = 3;
export const SECTIONS = Object.freeze(['primary', 'sensitivity', 'subgroup', 'moderator', 'secondary', 'small-study', 'safety', 'certainty', 'benchmark', 'descriptive', 'other']);
export const KINDS = Object.freeze(['pool', 'test', 'coefficient', 'contrast', 'descriptive', 'judgment', 'item', 'effect']);
export const STATUSES = Object.freeze(['registered', 'superseded', 'kept']);

// name: [label, decimals printed (0 a count)]
export const STATS = Object.freeze({
  trials: ['Trials', 0], outcomes: ['Outcomes', 0], participants: ['Participants', 0], k: ['k', 0],
  estimate: ['Estimate', 2], se: ['SE', 3], lo: ['Lower 95% CI', 2], hi: ['Upper 95% CI', 2], pi_lo: ['Lower PI', 2], pi_hi: ['Upper PI', 2],
  df: ['df', 1], p: ['p', 3], p_adj: ['p, adjusted', 3], p_m_adj: ['p, model-based, adjusted', 3], statistic: ['Statistic', 2], d1: ['df 1', 0], d2: ['df 2', 1], i2: ['I²', 1],
  median: ['Median', 1], q1: ['First quartile', 1], q3: ['Third quartile', 1], permutations: ['Permutations', 0],
  f_m: ['F, model-based', 2], d1_m: ['df 1, model-based', 0], d2_m: ['df 2, model-based', 0], p_m: ['p, model-based', 3],
  f_c: ['F, CR2', 2], d1_c: ['df 1, CR2', 0], d2_c: ['df 2, CR2', 1], p_c: ['p, CR2', 3], p_p: ['p, permutation', 3],
  trials_extracted: ['Trials extracted', 0], resp_trials: ['Responder trials', 0], resp_participants: ['Responder participants', 0],
  resp: ['Responders', 1], resp_lo: ['Responders lower 95% CI', 1], resp_hi: ['Responders upper 95% CI', 1],
  ratio: ['Sham/active ratio', 2], ratio_lo: ['Ratio lower 95% CI', 2], ratio_hi: ['Ratio upper 95% CI', 2], ratio_trials: ['Ratio trials', 0],
  share: ['Share, %', 1], distance: ['Distance from the threshold', 2], downgrades: ['Downgrades', 0],
  mdd: ['Minimum detectable difference', 2], k_novalue: ['Trials with no value', 0],
  weight: ['Weight', 2], smallest: ['Smallest outcome', 2], largest: ['Largest outcome', 2], flagged: ['Outcomes flagged', 0],
  r_trial: ['Outcomes with a trial-derived r', 0], changed: ['Outcomes changed by the measure', 0], changed_trials: ['Trials changed by the measure', 0],
  move_ci: ['Largest move of the estimate or a CI limit', 2], move_pi: ['Largest move of a prediction limit', 2], low_df: ['Interval below the minimum df', 0],
  fall: ['Fall in severity, %', 1], fall_lo: ['Fall in severity, % lower 95% CI', 1], fall_hi: ['Fall in severity, % upper 95% CI', 1], fall_pi_lo: ['Fall in severity, % lower PI', 1], fall_pi_hi: ['Fall in severity, % upper PI', 1],
  tau2: ['Between-trial variance', 4], se_pool: ['CR2 SE of the pool, in reference SDs', 4], ref_sd: ['Reference SD', 2], d_half: ['True difference at half power', 2],
  times_design: ['Times the design\u2019s participants', 1], n_exact: ['Participants per group before rounding up', 1], n_used: ['Participants per group used', 0],
  sd_used: ['SD used', 1], diff_used: ['Difference used', 1], sham_used: ['Sham change used', 2], active_used: ['Active-group improvement used', 1], pi_used: ['Prediction limit used', 1],
  events: ['Events', 0], k_all: ['All groups in the pool', 0],
  trial_min: ['Smallest trial value', 2], trial_max: ['Largest trial value', 2], levels_compared: ['Levels compared', 0],
  // batch 10 B (24 Nov 2026): a planning example checked by simulation, GRADE counts, a moderator model's coefficient budget
  sim_half: ['Power below 50% by simulation', 3], sim_neg: ['Difference zero or negative by simulation', 3], draws: ['Draws', 0], seed: ['Seed', 0], sim_agrees: ['Agrees with the integration', 0],
  high_trials: ['Trials at high risk', 0], high_participants: ['Participants in trials at high risk', 0], trials_all: ['Trials in the row', 0], participants_all: ['Participants in the row', 0], coefficients: ['Coefficients', 0], per10: ['Coefficients allowed (one per 10 trials)', 1],
  // batch 10 C (24 Nov 2026): the criterion of indirectness (the largest diagnosis's share of trials, share; of participants, share2; each one's
  // distance from two thirds), a GRADE domain within the margin of its threshold, a reasoned judgement whose pool has changed since
  share2: ['Share of participants, %', 1], distance2: ['Distance from the threshold, participants', 2], top_trials: ['Trials of the largest diagnosis', 0],
  top_participants: ['Participants of the largest diagnosis', 0], within: ['Within the margin of the threshold', 0], judgement_stale: ['Judgment made on another pool', 0],
  f_kh: ['F, Knapp–Hartung', 2], d1_kh: ['df 1, Knapp–Hartung', 0], d2_kh: ['df 2, Knapp–Hartung', 0], p_kh: ['p, Knapp–Hartung', 3],
});
// labels of the texts a run keeps (others are shown under their own name)
/** A row's labels: what it is about in words its id does not hold, so a table prints them without parsing a code or a group (an instrument
 *  of SI, the scope and level of a subgroup pool). Not printed numbers, not values; a run made before them has none. */
export const LABELS = Object.freeze({ scope: 'Scope', subgroup: 'Subgroup', instrument: 'Instrument', compared: 'Compared', model: 'Model', left: 'Left out', reference: 'Reference', registry: 'Registry' });
export const TEXT_LABELS = Object.freeze({ counts: 'Trials/outcomes/participants', ci_text: 'Estimate (95% CI)', pi_text: 'PI', class_text: 'Protocol structure (class level)',
  f_model: 'F (df), model-based', p_model: 'p, model-based (text)', f_cr2: 'F (df), CR2', p_cr2: 'p, CR2 (text)', p_perm: 'p, permutation (text)',
  k_level: 'Trials/outcomes at the level and at the reference', contrast_text: 'Contrast (95% CI)', smcr_counts: 'SMCR trials/participants', resp_counts: 'Responder trials/participants', resp_text: 'Responders % (95% CI)', ratio_text: 'Sham/active ratio (Fieller 95% CI)',
  judged: 'Reasoned judgement', reason: 'Reason', outcome: 'GRADE outcome', contrasts: 'Contrasts against the reference (CR2 95% CI)', reference_text: 'Reference level', budget: 'Coefficient budget', standing: 'Standing', standing_note: 'Standing, note',
  dx_top: 'Largest diagnosis', dx_shown: 'Other diagnoses that can be shown', dx_list: 'Diagnoses', judgement_note: 'Judgement, stale', sim_method: 'Simulation method' });

// ---- the change family: what its analysis codes are (lib/change-tables.mjs synthesisRowsOf) --------------------------------------------
const MEASURE = [[/^RESP/, 'proportion'], [/^(RATIO|BOOT)$/, 'ratio'], [/^SMD$/, 'SMD'], [/^SAE(-ITEM)?$/, 'rate'], [/^PCT$/, 'percent'], [/^EGGER/, 'slope'], [/^TRL-/, 'association'], [/^MR/, 'SMCR']];
export function classifyChange(code, values = {}) {
  const c = String(code || '');
  const section = /^(SMCR|SMCR-class|AGG|P)$/.test(c) ? 'primary' : /^(S\d|SI:|RESP:)/.test(c) ? 'sensitivity' : /^G:/.test(c) ? 'subgroup'
    : /^MR/.test(c) ? 'moderator' : /^EGGER/.test(c) ? 'small-study' : c === 'SAE' ? 'safety' : c === 'BENCH' ? 'benchmark' : c === 'PCT' ? 'descriptive'
      : c === 'GRADE' ? 'certainty' : /^(RW|ACT|RATIO|SMD|BOOT|TRL-|RESP$)/.test(c) ? 'secondary' : 'other';
  const kind = values.f_model != null || values.f_cr2 != null || /^EGGER/.test(c) ? 'test' : c === 'PCT' ? 'descriptive' : typeof values.estimate === 'number' ? 'pool' : 'descriptive';
  const set = section === 'sensitivity' ? c : c === 'RW' ? 'withdrawal' : c === 'ACT' ? 'active' : ['primary', 'subgroup', 'moderator', 'benchmark', 'small-study'].includes(section) ? 'primary' : '';
  return { section, kind, set, measure: (MEASURE.find(([re]) => re.test(c)) || [0, 'SMCR'])[1] };
}
export const FAMILIES = Object.freeze({ change: classifyChange });
// the analyses whose rows at one level are told apart by their title (a moderator model each), so their ids carry it from the first row on
export const BY_TITLE = Object.freeze({ change: code => /^MR/.test(String(code || '')) });

// "0.25 (2, 121)" -> [0.25, 2, 121]; a p printed as "0.776" -> 0.776 ("< 0.001" is no number)
const num = t => { const x = Number(String(t).trim()); return t != null && String(t).trim() !== '' && Number.isFinite(x) ? x : null; };
export function parseF(text) {
  const m = /^\s*(-?[\d.]+)\s*\(\s*([\d.]+)\s*,\s*([\d.]+)\s*\)\s*$/.exec(String(text ?? ''));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
// the numbers a test's texts carry, under their STATS names
function testStats(v) {
  const out = {};
  for (const [t, f, d1, d2] of [['f_model', 'f_m', 'd1_m', 'd2_m'], ['f_cr2', 'f_c', 'd1_c', 'd2_c']]) { const x = parseF(v[t]); if (x) [out[f], out[d1], out[d2]] = x; }
  for (const [t, p] of [['p_model', 'p_m'], ['p_cr2', 'p_c'], ['p_perm', 'p_p']]) { const x = num(v[t]); if (x != null) out[p] = x; }
  return out;
}

// a row may also name its measure where its code cannot (an item of SAE-ITEM is a count, a rate per participant or per unit of exposure)
const DECLARED = ['term', 'kind', 'section', 'set', 'measure'];
const splitId = id => { const s = String(id || ''), bar = s.indexOf('|'); return bar < 0 ? [s, ''] : [s.slice(0, bar), s.slice(bar + 1).replace(/#\d+$/, '')]; };
/**
 * v2 outputs ([{ id, title, level, text, nums, values, reads }], lib/analysis-run.mjs) as result rows, nothing dropped: a numeric value
 * goes to `stats` (also one STATS does not name: what the engine gives is kept, and `unknownStats` lists it), every text value to `texts`
 * as it was, and a test's printed F and p also to their numbers. Returns { rows, aliases, unknownStats }.
 */
export function rowsOfOutputs(outputs = [], { family = 'change' } = {}) {
  const classify = FAMILIES[family] || (() => ({ section: 'other', kind: 'descriptive', set: '', measure: '' }));
  const base = outputs.map(o => { const [analysis, group] = splitId(o.id); return { o, analysis, group: o.level != null && o.level !== '' ? String(o.level) : group }; });
  // a row's term: its title for an analysis whose rows are told apart by title (BY_TITLE: each moderator model), else only when an earlier
  // row of the run already holds analysis|group, so the first keeps the bare id whatever the run emits after it
  const byTitle = BY_TITLE[family] || (() => false), taken = new Set();
  const seen = new Map(), aliases = {}, unknown = new Set(), rows = [];
  base.forEach(({ o, analysis, group }, order) => {
    const v = o.values && typeof o.values === 'object' ? o.values : {}, stats = {}, texts = {};
    for (const [k, x] of Object.entries(v)) {
      if (typeof x === 'number') { stats[k] = x; if (!STATS[k]) unknown.add(k); } else if (typeof x === 'string') texts[k] = x;
    }
    const derived = [];
    for (const [k, x] of Object.entries(testStats(v))) if (!(k in stats)) { stats[k] = x; derived.push(k); }
    // a term the row declares (a GRADE domain, a coefficient: lib/change-tables.mjs) is its own; else as below
    const bare = `${analysis}|${group}`, term = typeof o.term === 'string' && o.term ? o.term : byTitle(analysis) || taken.has(bare) ? String(o.title || '') : '';
    taken.add(bare);
    let id = `${analysis}|${group}${term ? `|${term}` : ''}`;
    const n = (seen.get(id) || 0) + 1; seen.set(id, n);
    if (n > 1) id = `${id}#${n}`;
    const c0 = classify(analysis, v), c = { ...c0, ...(SECTIONS.includes(o.section) ? { section: o.section } : {}), ...(KINDS.includes(o.kind) ? { kind: o.kind } : {}), ...(typeof o.set === 'string' ? { set: o.set } : {}), ...(typeof o.measure === 'string' && o.measure ? { measure: o.measure } : {}) };
    const row = { id, analysis, title: String(o.title || ''), section: c.section, kind: c.kind, set: c.set, group, term, measure: c.measure, order, stats, texts,
      note: typeof v.note === 'string' ? v.note : '', text: String(o.text || ''), nums: Array.isArray(o.nums) ? [...o.nums] : [], ...(Array.isArray(o.reads) ? { reads: [...o.reads] } : {}), ...(derived.length ? { derived } : {}), ...(o.level == null || o.level === '' ? { v2level: o.level ?? null } : {}) };
    if (id !== o.id) { row.v2 = String(o.id); aliases[o.id] = id; }
    // what the output itself declared (term, kind, section, set), so the output is given back as it was
    const declared = Object.fromEntries(DECLARED.filter(k => typeof o[k] === 'string').map(k => [k, o[k]]));
    if (Object.keys(declared).length) row.declared = declared;
    const labels = o.labels && typeof o.labels === 'object' && !Array.isArray(o.labels) ? Object.entries(o.labels).filter(([, x]) => typeof x === 'string' && x !== '') : [];
    if (labels.length) row.labels = Object.fromEntries(labels);
    rows.push(row);
    if (family === 'change') rows.push(...splitOf(row));
  });
  return { rows, aliases, unknownStats: [...unknown].sort() };
}

// v2 rows that hold more than one result (docs/Datasets_as_queries_2026-11.md, part 2): the benchmark keeps the SMCR, the responders and the
// sham/active ratio of a class in one row, and the percent improvement its median and quartiles in estimate, lo and hi. The row stays as it
// was (its id and every field a manuscript link binds); beside it each other measure is a row of its own (`of`: the row it is read from, no v2
// output of its own), and the percent row also names its median and quartiles (`derived`: not a value of the v2 output)
function splitOf(row) {
  const st = row.stats, tx = row.texts, out = [];
  if (row.analysis === 'PCT') {
    const add = { median: st.estimate, q1: st.lo, q3: st.hi };
    for (const [k, x] of Object.entries(add)) if (typeof x === 'number' && !(k in st)) { st[k] = x; (row.derived ||= []).push(k); }
    row.kind = 'descriptive';
  }
  if (row.analysis === 'BENCH') {
    const part = (term, measure, stats, text) => { const s1 = Object.fromEntries(Object.entries(stats).filter(([, x]) => typeof x === 'number'));
      if (Object.keys(s1).length) out.push({ ...row, id: `${row.id}|${term}`, term, measure, kind: 'pool', stats: s1, texts: text ? { ci_text: text } : {}, text: text || '', nums: [], note: '', of: row.id }); };
    // in percent, as the responders' own rows (RESP) and the row's text are; the benchmark row keeps them as a fraction (resp, resp_lo, resp_hi)
    const pc = x => (typeof x === 'number' ? x * 100 : x);
    part('Responders', 'proportion', { trials: st.resp_trials, participants: st.resp_participants, estimate: pc(st.resp), lo: pc(st.resp_lo), hi: pc(st.resp_hi) }, tx.resp_text);
    part('Ratio', 'ratio', { trials: st.ratio_trials, estimate: st.ratio, lo: st.ratio_lo, hi: st.ratio_hi }, tx.ratio_text);
  }
  // a split row reads what its row read (the union: it rests on no more than that), and has no v2 id or level of its own
  for (const r of out) { delete r.derived; delete r.v2; delete r.v2level; delete r.declared; }
  return out;
}

/** The v2 outputs of a run's rows: each row that has one (not a row split from another, `of`), in order. */
export const outputsOfRows = rows => (rows || []).filter(r => !r.of).map(outputOfRow);

/** Project a stored run to the output shape used for manuscript bindings and reproduction. */
export const runWithOutputs = run => ({ ...run, outputs: outputsOfRows(run.rows) });

/** A result row as the v2 output it came from (the manuscript's links and the tools read that shape): { id, title, level, text, nums, values, reads? }. */
export function outputOfRow(row) {
  const derived = new Set(row.derived || []), values = {};
  for (const [k, x] of Object.entries(row.texts || {})) values[k] = x;
  for (const [k, x] of Object.entries(row.stats || {})) if (!derived.has(k)) values[k] = x;
  return { id: row.v2 || row.id, title: row.title, level: 'v2level' in row ? row.v2level : row.group, text: row.text || '', nums: row.nums || [], values, ...(row.declared || {}), ...(row.labels ? { labels: { ...row.labels } } : {}), ...(row.reads ? { reads: row.reads } : {}) };
}

/** What is wrong with a result row, or '' (`strict`: every stat must be a STATS name, as for rows written from outside). */
export function rowProblem(row, { strict = false } = {}) {
  if (!row || typeof row !== 'object') return 'a row is an object';
  if (!row.id || !row.analysis) return 'a row needs id and analysis';
  if (!SECTIONS.includes(row.section)) return `section "${row.section}" is not one of ${SECTIONS.join(', ')}`;
  if (!KINDS.includes(row.kind)) return `kind "${row.kind}" is not one of ${KINDS.join(', ')}`;
  for (const [k, x] of Object.entries(row.stats || {})) {
    if (typeof x !== 'number' || !Number.isFinite(x)) return `stat ${k} is not a finite number`;
    if (strict && !STATS[k]) return `stat ${k} is not a registered statistic (lib/result-rows.mjs STATS)`;
  }
  return '';
}

/**
 * A run read for the store: a v1 or v2 run.json (kind lykos-run) or a run the store already holds (v3), as { kind, v: 3, id, family, at,
 * status, inputHash, code, effectsHash, rows, aliases, valueIds, trials, … }. Throws when it is not a run, or is of a newer version.
 */
export function storeRun(x, { status = 'registered' } = {}) {
  if (!x || typeof x !== 'object' || x.kind !== RUN_KIND || !(Number(x.v) >= 1)) throw new Error('not a Lykos run record (kind lykos-run)');
  if (Number(x.v) > STORE_RUN_V) throw new Error(`run ${x.id} is of version ${x.v}, newer than this Lykos reads (${STORE_RUN_V})`);
  if (!STATUSES.includes(status)) throw new Error(`status is one of ${STATUSES.join(', ')}`);
  if (!x.id) throw new Error('a run needs an id');
  const { outputs, rows: rows0, aliases: a0, ...rest } = x;
  const made = Number(x.v) === STORE_RUN_V ? { rows: Array.isArray(rows0) ? rows0 : [], aliases: a0 || {} } : rowsOfOutputs(Array.isArray(outputs) ? outputs : [], { family: x.family || 'change' });
  const bad = made.rows.map(r => rowProblem(r)).find(Boolean);
  if (bad) throw new Error(`run ${x.id}: ${bad}`);
  return { ...rest, v: STORE_RUN_V, ...(Number(x.v) < STORE_RUN_V ? { readFrom: Number(x.v) } : {}), status, rows: made.rows, aliases: made.aliases,
    valueIds: Array.isArray(x.valueIds) ? x.valueIds : [], ...(Array.isArray(x.trials) ? { trials: x.trials } : {}) };
}

/** The store's runs with `run` put in: the same id replaced, an earlier cited run of its family marked superseded (kept whole). */
export function withRun(list, run) {
  const out = (Array.isArray(list) ? list : []).filter(r => r?.id !== run.id)
    .map(r => (run.status === 'registered' && r.status === 'registered' && (r.family || 'change') === (run.family || 'change') ? { ...r, status: 'superseded' } : r));
  return [...out, run];
}

/** The run a query names: 'registered' (the newest registered), a run id, or the start of one; null when none. */
export function runNamed(list, name) {
  const runs = Array.isArray(list) ? list : [], n = String(name || 'registered');
  if (n === 'registered') return runs.filter(r => r.status === 'registered').at(-1) || null;
  return runs.find(r => r.id === n) || (runs.filter(r => String(r.id).startsWith(n)).length === 1 ? runs.find(r => String(r.id).startsWith(n)) : null);
}
