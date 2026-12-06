// Syntheses › Explore (docs/Explore_And_Help.md): a question asked of the change syntheses in a meeting, answered on the page from the rows
// the primary analysis pools (lib/change-explore.mjs). Split by a field, keep only some of a field's levels, leave trials out; the table
// gives each group's pool with its p value and the difference it could detect, the test between the groups, and the pairwise differences
// with Holm's adjustment. The page reads the project and changes nothing: the plan, its registered subgroups and the manuscript's numbers
// stay as they are, and an answer the plan does not name is marked post hoc.
import { store$get as get, store$update as update, store$viewOnly as viewOnly } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion, lib_ui_components$pageProgress as pageProgress } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { changeInputsKnown, changeInputs } from './change-records.mjs';
import { exploreSoon } from './explore-run.mjs';
import { exploreColumns, splitColumns, exploreTsv, exploreForest, levelOf, levelLabel, rowSetOf, rowSetsOffered, keepOf, keptSplit, FIELD_GROUPS, EXPLORE_KINDS } from './change-explore.mjs';
import { funnelChart } from './charts.mjs';
import { dataTable, wireDataTable, tableTsv, tableSpec, sigOf, sigMark, sigLegend, matrixKey } from './data-table.mjs';
import { scatterChart } from './charts.mjs';
import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { axisRange, poolPlot } from './change-pool-plot.mjs';
import { forestSection, drawForest } from './explore-forest.mjs';
import { studyRow, studyList, wireStudyRows } from './figure-drill.mjs';
import { lib_lazy$lazyModule as lazyModule } from "../boot.mjs";
// a row's values and their proofs in Details (lib/row-sources.mjs), loaded by the app; the Summary page, read only, carries it not
const rowSources = lazyModule(() => import('./row-sources.mjs'), 'the row sources');
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { exploreMethod, medianSplitMethod, pairwiseMethod, htzTest, methodHtml, methodText, METHOD_REFS } from './method-words.mjs';

const q = { set: 'primary', kind: 'split', by: '', only: {}, without: [] };   // the question, kept while the app is open
let rowsOf = { key: '', prim: null, plan: null, columns: [] };
const answers = new Map();
let offeredOf = { key: '', list: [] };

/** The rows of the question's set (lib/change-explore.mjs ROW_SETS) of these inputs, made once per set of inputs and set. */
function primaryRows(inputs) {
  // the sets these inputs have rows in, once per set of inputs (each read is a few ms on Sham)
  if (offeredOf.key !== inputs.key) offeredOf = { key: inputs.key, list: rowSetsOffered(inputs).filter(d => d.key === 'primary' || rowSetOf(inputs, d.key)?.rows.length) };
  const offered = offeredOf.list;
  if (!offered.some(d => d.key === q.set)) q.set = 'primary';
  const key = `${inputs.key}|${q.set}`;
  if (rowsOf.key === key) return rowsOf;
  const set = rowSetOf(inputs, q.set), plan = set.plan, prim = set.rows;
  // answers are kept by the rows' key and the question (questionKey), so switching Rows and back answers at once; other inputs' go
  for (const k of answers.keys()) if (!k.startsWith(`${inputs.key}|`)) answers.delete(k);
  // a question about a field or a trial these rows no longer have is dropped
  // the plan's subgroups split the sham arms; of the other sets only the responders' split by the plan's `by` is the run's own
  const planned = c => (q.set === 'primary' ? c.planned : q.set === 'responders' && c.key === (plan.by || 'indication_class'));
  const columns = exploreColumns(prim, plan).map(c => ({ ...c, planned: planned(c) })), keys = new Set(columns.map(c => c.key)), names = new Set(prim.map(r => r.trial));
  if (!splitColumns(columns).some(c => c.key === q.by)) q.by = '';
  for (const k of Object.keys(q.only)) if (!keys.has(k)) delete q.only[k];
  q.without = q.without.filter(t => names.has(t));
  return (rowsOf = { key, prim, plan, columns, set, offered });
}
/** The question's answer: { value } | { error } | { pending } (a promise that settles when it is in). The fits run in Explore's worker
 *  (lib/explore-run.mjs: 0.1 to 0.6 s a question on Sham, more for the responders' GLMMs), so a press never freezes the page. */
/** The question as a key: a field with no level kept is no narrowing, and the order of picks does not matter. */
export function questionKey(x = q) {
  const only = Object.entries(x.only || {}).filter(([, v]) => v?.length).map(([k, v]) => [k, [...v].sort()]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return JSON.stringify([x.set, x.kind || 'split', x.kind && x.kind !== 'split' ? '' : x.by || '', only, [...(x.without || [])].sort()]);
}
const KEEP_ANSWERS = 200;
/** One set's answer to the question (its rows' key and rows), asked once and kept. */
function answerOf(rowsKey, rows, plan, setKey, opts) {
  const key = `${rowsKey}|${questionKey({ ...q, set: setKey, ...(opts.kind === 'split' && q.kind === 'sets' ? { kind: 'split', by: '' } : {}) })}`;
  let got = answers.get(key);
  if (!got) {
    got = { pending: exploreSoon(rows, { ...opts, minTrials: plan.minTrials ?? 3, plan, set: setKey }, rowsKey)
      .then(value => { answers.set(key, { value }); }, error => { answers.set(key, { error }); }) };
    answers.set(key, got);
    while (answers.size > KEEP_ANSWERS) answers.delete(answers.keys().next().value);
  }
  return got;
}
/** The question's answer: { value } | { error } | { pending } (a promise that settles when it is in). The fits run in Explore's worker
 *  (lib/explore-run.mjs), so a press never freezes the page. Compare row sets asks each set the same narrowing, unsplit. */
function answer(r, inputs) {
  const narrow = { only: q.only, without: q.without };
  if (q.kind === 'sets') {
    const each = r.offered.map(d => {
      const set = d.key === q.set ? r.set : rowSetOf(inputs, d.key);
      return set?.rows.length ? { d, got: answerOf(`${inputs.key}|${d.key}`, set.rows, set.plan, d.key, { ...narrow, kind: 'split', by: null }) } : null;
    }).filter(Boolean);
    const pend = each.filter(x => x.got.pending);
    if (pend.length) return { pending: Promise.all(pend.map(x => x.got.pending)) };
    const bad = each.find(x => x.got.error);
    if (bad) return { error: bad.got.error };
    const first = each[0]?.got.value;
    // each set unnarrowed is the run's own pool; a narrowing is post hoc
    return { value: { kind: 'sets', sets: each.map(x => ({ ...x.d, a: x.got.value })), posthoc: Object.values(q.only).some(v => v?.length) || q.without.length > 0, removed: first?.removed || { trials: 0, outcomes: 0 }, k_trials: first?.k_trials ?? 0, levels: [], left: [], pairs: [] } };
  }
  return answerOf(r.key, r.prim, r.plan, q.set, { ...narrow, kind: q.kind || 'split', by: q.kind === 'split' ? q.by || null : null });
}


const f2 = x => (x == null || !Number.isFinite(x) ? '' : (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '−'));
const pT = p => (p == null || !Number.isFinite(p) ? '' : p < 0.001 ? '<0.001' : p.toFixed(3));
/** "p = 0.042", or "p < 0.001" (never "p = <0.001"). */
const pEq = p => (p == null || !Number.isFinite(p) ? 'p not estimable' : p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`);
const ci = (est, lo, hi) => (est == null ? '' : `${f2(est)} (${f2(lo)} to ${f2(hi)})`);
const f1 = x => (x == null || !Number.isFinite(x) ? '' : x.toFixed(1));
const ciPct = (est, lo, hi) => (est == null ? '' : `${f1(est)} (${f1(lo)} to ${f1(hi)})`);
const plotOf = p => (p?.est == null ? null : { est: p.est, lo: p.ci_lo, hi: p.ci_hi, pi_lo: null, pi_hi: null });

/** What the question narrows, in words: the levels kept and the trials left out. */
export function narrowedText(r, a) {
  const label = k => r.columns.find(c => c.key === k)?.label || k;
  const kept = Object.entries(q.only).filter(([, v]) => v.length).map(([k, v]) => `${label(k)}: ${v.map(l => levelLabel(r.plan, l)).join(', ')}`);
  const out = q.without.length ? [`Without ${q.without.join(', ')}`] : [];
  const parts = [...kept, ...out];
  return parts.length ? `${parts.join('. ')}. ${a.removed.trials} of ${a.removed.trials + a.k_trials} trials left out.` : '';
}

/** A level's name as the table prints it: a number's group in words with its unit, else the plan's label of the level. */
const nameOf = (r, x) => x.label || levelLabel(r.plan, x.level);
const parentOf = (r, x) => {
  const by = r.columns.find(c => c.key === q.by);
  if (!by?.parent || x.level == null) return '';
  const row = r.prim.find(p => levelOf(p, q.by) === x.level);
  return row ? levelLabel(r.plan, levelOf(row, by.parent)) : '';
};
let pairsView = 'list';   // the differences between groups as a list or as a matrix, kept while the app is open
const focus = { key: '', levels: [] };   // the forest's groups a row or a matrix cell asked for; every group when empty

/** The test that answers the question, first and in words (the owner, 28 Nov 2026: "i cannot understand what does the p values ... give us"). */
function testsHtml(r, a, by) {
  const resp = q.set === 'responders';
  const lines = [a.mixed ? `${a.mixed} ${a.mixed === 1 ? 'trial has' : 'trials have'} outcomes in more than one group, so the groups are pooled each and not compared.` : '',
    by && a.levels.length < 2 ? `Fewer than two groups have ${r.plan.minTrials ?? 3} trials or more, so no groups are compared.` : '',
    resp && a.levels.length >= 2 ? 'Responder groups are pooled each and not compared: the cited run has no test between them.' : ''].filter(Boolean);
  return (a.test ? omnibusHtml(a) : '') + lines.map(t => `<p class="meta" data-explore-test>${esc(t)}</p>`).join('');
}

/**
 * The answer to "do the groups differ?", as the section's headline (the owner, 30 Nov 2026: "what analysis did we use for group difference
 * and why do you write it like it is a nonimportant fact"): the test's name, F with its two df and p, the verdict, and how the differences
 * below follow from it. One test, no adjustment: a p below 0.05 is the heavier fill a significant cell has, and said in words.
 */
export function omnibusHtml(a) {
  const t = a.test, sig = t.p != null && t.p < 0.05;
  const stat = `F(${t.df1}, ${f2(t.df2)}) = ${f2(t.F)}, ${pEq(t.p)}`;
  const verdict = t.p == null || !Number.isFinite(t.p) ? 'not estimable' : sig ? 'the groups differ' : 'no clear difference between the groups';
  // the pairs compare the groups with enough trials (levelsCompared); the cited run's term may hold more levels than those
  const follow = !a.pairs.length ? '' : t.df1 === a.levels.length - 1 ? 'The differences between groups below follow up this test, each pair from the same model, Holm-adjusted.'
    : `This test is the cited run's, over every level of the plan's term; the differences below compare the ${a.levels.length} groups with enough trials, Holm-adjusted.`;
  // the test's method from the test itself (lib/method-words.mjs): the constraints it could test, whether it is the cited run's term
  const method = `Multilevel meta-regression (outcomes within trials, REML) with the grouping as its moderator; ${htzTest(t).line}.`;
  return `<div class="syn-explore-omnibus" data-explore-test${sig ? ' data-sig="strong"' : ''}><h3>Do the groups differ?</h3>
    <p class="syn-explore-answer"><strong>${esc(stat)}</strong>: ${esc(verdict)}.</p>
    <p class="meta">${esc(`${method}${t.as === 'term' ? ' The cited run\'s test.' : ''}${follow ? ` ${follow}` : ''}`)}</p></div>`;
}

/** The levels' table: the pool of all the rows pinned first, each group, then the groups with too few trials, every column sortable. */
function levelsTable(r, a, by) {
  const resp = q.set === 'responders', mt = r.plan.minTrials ?? 3;
  const all = { level: null, label: by ? 'All' : 'Pooled', k_trials: a.k_trials, k_outcomes: a.k_outcomes, pool: a.pool, detectable: a.detectable };
  const nestedBy = !!by?.parent, groups = [...a.levels, ...a.left];
  // an indication within its class: listed by class, the pooled ones first in each, so a class's indications read together
  if (nestedBy) groups.sort((x, y) => parentOf(r, x).localeCompare(parentOf(r, y)) || ((x.pool.est == null) - (y.pool.est == null)) || nameOf(r, x).localeCompare(nameOf(r, y)));
  const items = [all, ...groups];
  const range = axisRange(items.map(x => ({ plot: plotOf(x.pool) })));
  const est = resp ? (x => ciPct(x.est, x.ci_lo, x.ci_hi)) : (x => ci(x.est, x.ci_lo, x.ci_hi));
  const notPooled = x => `Not pooled: ${x.k_trials} ${x.k_trials === 1 ? 'trial' : 'trials'}, ${mt} needed`;
  const nested = !!by?.parent;
  const columns = [
    { key: 'level', label: by ? by.label : r.set.label, cls: 'syn-c-title', cellCls: 'syn-res-title', cell: x => esc(nameOf(r, x)), sort: x => nameOf(r, x), hideable: false },
    ...(nested ? [{ key: 'parent', label: r.columns.find(c => c.key === by.parent)?.label || 'Class', cell: x => esc(parentOf(r, x)), sort: x => parentOf(r, x) }] : []),
    { key: 'plot', label: '', cls: 'syn-c-plot', cellCls: 'syn-res-plot', sortable: false, hideable: false, cell: x => poolPlot(plotOf(x.pool), range), text: () => '' },
    { key: 'est', label: resp ? 'Responders, % (95% CI)' : 'SMCR (95% CI)', cellCls: 'syn-res-num', sort: x => x.pool.est,
      cell: x => (x.pool.est == null ? `<span class="meta">${esc(notPooled(x))}</span>` : `<strong>${esc(est(x.pool))}</strong>`), text: x => (x.pool.est == null ? notPooled(x) : est(x.pool)) },
    ...(resp ? [] : [{ key: 'p', label: 'p vs no change', title: 'Whether the group\'s mean change differs from zero', cellCls: 'syn-res-num', sort: x => x.pool.p, cell: x => esc(pT(x.pool.p)),
      sig: x => (x.level == null ? sigOf(x.pool.p) : sigOf(x.pool.p, x.p_holm)) },
    ...(a.levels.length > 1 ? [{ key: 'p_holm', label: 'p, Holm', title: 'Holm\'s adjustment over the groups', cellCls: 'syn-res-num', sort: x => x.p_holm, cell: x => esc(pT(x.p_holm)) }] : [])]),
    { key: 'trials', label: 'Trials', cellCls: 'syn-res-num', sort: x => x.k_trials, cell: x => String(x.k_trials) },
    { key: 'outcomes', label: resp ? 'Arms' : 'Outcomes', cellCls: 'syn-res-num', sort: x => x.k_outcomes, cell: x => String(x.k_outcomes) },
    ...(resp ? [] : [{ key: 'detectable', label: 'Detectable difference', title: 'The difference a two-sided 5% test would detect with 80% power', cellCls: 'syn-res-num', sort: x => x.detectable, cell: x => esc(f2(x.detectable)) }]),
  ];
  const title = x => [nameOf(r, x), `${x.k_trials} trials, ${x.k_outcomes} ${resp ? 'arms' : 'outcomes'}`, x.pool.est == null ? notPooled(x) : `${resp ? 'Responders' : 'SMCR'} ${est(x.pool)}`,
    !resp && x.pool.p != null ? `p vs no change ${pT(x.pool.p)}${x.p_holm != null ? `, Holm ${pT(x.p_holm)}` : ''}` : ''].filter(Boolean).join('. ');
  // a group's press opens its rows beneath it: each outcome's effect with its interval, the trial's name opening its data (the owner, 28 Nov
  // 2026: "when clicked to the rows of the table etc i cannot see details"); a group with too few trials to pool lists its rows too
  const forest = by ? exploreForest(r.prim, a, { only: q.only, without: q.without, plan: r.plan }).rows.filter(x => !x.pooled && !x.interval) : [];
  const keptRow = x => !q.without.includes(x.trial) && Object.entries(q.only).every(([k, v]) => !v.length || v.includes(levelOf(x, k)));
  const one = x => (resp ? { label: x.trial, value: 100 * x.responders_k / x.responders_n, lo: null, hi: null, paperId: x.paper_id }
    : { label: `${x.trial}, ${x.outcome_slot || ''}`.replace(/, $/, ''), value: x.yi, lo: x.yi - 1.959964 * Math.sqrt(x.vi), hi: x.yi + 1.959964 * Math.sqrt(x.vi), paperId: x.paper_id });
  // a group's trials, one entry a trial with each of its outcomes' effects (the labels are "Trial, o1"); a group with too few trials to pool
  // lists its rows too
  const trialsOf = x => {
    let rows = forest.filter(f => f.group === nameOf(r, x));
    if (!rows.length) rows = r.prim.filter(p => keptRow(p) && levelOf(p, q.by) === x.level).map(one);
    const val = f => (resp ? `${f1(f.value)}%` : ci(f.value, f.lo, f.hi)), trials = new Map();
    for (const f of rows) { const m = /^(.*), (o\d+)$/.exec(f.label), t = m ? m[1] : f.label; if (!trials.has(t)) trials.set(t, { trial: t, paperId: f.paperId, items: [], keys: new Set() }); trials.get(t).items.push(m && !resp ? `Outcome ${m[2].slice(1)} ${val(f)}` : val(f)); }
    // the cells each trial's rows read (change rows' source_keys): the values the group used, shown with their proofs in Details
    const byPaper = new Map([...trials.values()].map(t => [t.paperId, t]));
    for (const p of r.prim) if (keptRow(p) && levelOf(p, q.by) === x.level) for (const k of p.source_keys || []) byPaper.get(p.paper_id)?.keys.add(k);
    return [...trials.values()];
  };
  // a group's press shows its trials in the Details pane, as every list of the app does (the owner, 28 Nov 2026: "not adding in the table but
  // showing in right pane details"), paged there; the forest shows the group
  groupsShown = new Map(by ? groups.map(x => [String(x.level), { name: nameOf(r, x), resp, trials: () => trialsOf(x) }]) : []);
  return dataTable({ id: 'syn-explore-table', label: 'Explore', file: `Explore ${by ? by.label : r.set.label}`, cls: 'cl syn-results syn-change-table', columns, overflow: false,
    rows: items.map(x => ({ data: x, pinned: x.level == null, title: title(x), attrs: { 'data-explore-level': x.level == null ? (by ? 'All' : 'Pooled') : x.level,
      ...(by && x.level != null && String(x.level) === picked.level && picked.key === questionKey() ? { 'aria-current': 'true' } : {}) }, open: by && x.level != null ? x.level : null })),
    onRow: level => { focus.key = questionKey(); focus.levels = [level]; picked.key = questionKey(); picked.level = String(level); picked.page = 1; drawAgain?.(); ctxNow?.showDetails?.(); ctxNow?.refreshDetails?.(); } });
}

/** The pair "x minus y" of the differences, turned round (sign and interval) when it was fitted as y − x; null when neither was. */
export function matrixPair(pairs, x, y) {
  const c = pairs.find(p => String(p.a) === String(x) && String(p.b) === String(y)); if (c) return c;
  const d = pairs.find(p => String(p.a) === String(y) && String(p.b) === String(x));
  return d ? { ...d, a: d.b, b: d.a, est: d.est == null ? null : -d.est, lo: d.hi == null ? null : -d.hi, hi: d.lo == null ? null : -d.lo } : null;
}
/** A matrix cell's mark: by the Holm p only ('strong'), since a cell shows no unadjusted p for a lone star to stand beside. */
export const matrixSig = c => (c.p_adj != null && Number.isFinite(c.p_adj) && c.p_adj < 0.05 ? 'strong' : null);
const pairText = (L, x, y, c) => `${L(x)} minus ${L(y)}: ${ci(c.est, c.lo, c.hi)}, p ${pT(c.p)}, Holm p ${pT(c.p_adj)}`;

/** The differences between groups: a sortable list, or a matrix of row minus column (the owner, 28 Nov 2026: "for this you can also create a matrix"). */
function pairsHtml(r, a) {
  if (!a.pairs.length) return '';
  // a level's name as the levels' table prints it (a number's group in words), else the plan's label
  const own = new Map([...a.levels, ...a.left].filter(x => x.label).map(x => [String(x.level), x.label]));
  const L = l => own.get(String(l)) || levelLabel(r.plan, l), bar = uiBar({ kind: 'tools', density: 'dense', label: 'Differences between groups', id: 'syn-explore-pairs-bar',
    filters: [{ type: 'select', id: 'syn-explore-pairs-view', label: 'Show as', options: [['list', 'List'], ['matrix', 'Matrix']], value: pairsView }] });
  let body;
  if (pairsView === 'matrix') {
    const levels = [...new Set(a.pairs.flatMap(c => [c.b, c.a]))].sort((x, y) => L(x).localeCompare(L(y))), max = Math.max(...a.pairs.map(c => Math.abs(c.est ?? 0)), 1e-9);
    const picked = focus.key === questionKey() && focus.levels.length === 2 ? matrixPair(a.pairs, ...focus.levels) : null;
    const isPicked = (x, y) => !!picked && String(focus.levels[0]) === String(x) && String(focus.levels[1]) === String(y);
    const cell = (x, y) => {
      if (x === y) return '<td class="ui-matrix-self"></td>';
      const c = matrixPair(a.pairs, x, y); if (!c || c.est == null) return '<td></td>';
      // the cell holds the difference and its mark; the interval and both p values are its title and the line under the matrix (30 Nov
      // 2026: an interval and a p in each of 8 columns ran into the next cell). Marked by the Holm p alone: the cell prints no other p
      const sig = matrixSig(c), full = pairText(L, x, y, c);
      return `<td data-dir="${c.est >= 0 ? 'up' : 'down'}" style="--size:${(Math.abs(c.est) / max).toFixed(3)}"${sig ? ` data-sig="${sig}"` : ''}><button type="button" class="ui-matrix-cell" data-explore-pair="${esc(`${x}|${y}`)}"${isPicked(x, y) ? ' aria-current="true"' : ''}
        title="${esc(full)}" aria-label="${esc(full)}" data-full="${esc(full)}">${esc(f2(c.est))}${sig ? sigMark(sig) : ''}</button></td>`;
    };
    const anySig = a.pairs.some(c => matrixSig(c));
    body = tableRegion({ label: 'Differences between groups, row minus column', sticky: true, html: `<table class="ui-matrix ui-matrix-compact" id="syn-explore-matrix" style="--cols:${levels.length}"><thead><tr><th scope="col">Row minus column</th>${levels.map(y => `<th scope="col">${esc(L(y))}</th>`).join('')}</tr></thead>
      <tbody>${levels.map(x => `<tr><th scope="row">${esc(L(x))}</th>${levels.map(y => cell(x, y)).join('')}</tr>`).join('')}</tbody></table>` })
      + `<p class="meta ui-matrix-read" id="syn-explore-pair-read" aria-live="polite">${esc(picked ? pairText(L, ...focus.levels, picked) : 'Point at a cell for its interval and p values.')}</p>`
      + matrixKey({ max, marks: { strong: anySig }, nominal: false });
  } else {
    body = dataTable({ id: 'syn-explore-pairs', label: 'Differences between groups', cls: 'cl syn-results syn-change-table', columns: [
      { key: 'pair', label: 'Difference', cls: 'syn-c-title', cellCls: 'syn-res-title', hideable: false, cell: c => esc(`${L(c.a)} − ${L(c.b)}`), sort: c => `${L(c.a)} ${L(c.b)}` },
      { key: 'est', label: 'Estimate (95% CI)', cellCls: 'syn-res-num', sort: c => c.est, cell: c => `<strong>${esc(ci(c.est, c.lo, c.hi))}</strong>`, text: c => ci(c.est, c.lo, c.hi) },
      { key: 'p', label: 'p', cellCls: 'syn-res-num', sort: c => c.p, cell: c => esc(pT(c.p)) },
      { key: 'p_adj', label: 'p, Holm', title: 'Holm\'s adjustment over these comparisons', cellCls: 'syn-res-num', sort: c => c.p_adj, cell: c => esc(pT(c.p_adj)), sig: c => sigOf(c.p, c.p_adj) },
      { key: 'detectable', label: 'Detectable difference', cellCls: 'syn-res-num', sort: c => c.detectable, cell: c => esc(f2(c.detectable)) }],
      rows: a.pairs.map(c => ({ data: c, open: `${c.a}|${c.b}`, title: `${L(c.a)} minus ${L(c.b)}: ${ci(c.est, c.lo, c.hi)}, p ${pT(c.p)}, Holm ${pT(c.p_adj)}` })),
      onRow: pair => { focus.key = questionKey(); focus.levels = pair.split('|'); pickGroups(pair); drawAgain?.(); ctxNow?.showDetails?.(); ctxNow?.refreshDetails?.(); } })
      + (a.pairs.some(c => sigOf(c.p, c.p_adj)) ? sigLegend() : '');
  }
  return `<section class="syn-sec syn-explore-sec" id="syn-explore-pairs-sec"><h3>Differences between groups</h3>${bar}${body}${methodHtml(pairwiseMethod())}</section>`;
}

/** A number asked of the rows: the meta-regression (slope, p, R²) and its bubble plot, then the two groups at the median. */
function regressionHtml(r, a, by, note = '') {
  const g = a.regression;
  if (!g) return `<section class="syn-sec syn-explore-sec"><p class="note" role="status">${esc(`${by.label} could not be fitted as a meta-regression on these rows.`)}</p></section>`;
  // the slope per the plan's display step (per 12 weeks, per 10 years) where it has one, else per the model's own step; three decimals
  // below a step of 0.1, so a slope per week is not printed as 0.00
  const per = g.display || g.step || 1, k = g.display ? g.display / (g.step || 1) : 1;
  const unit = g.unit ? (per !== 1 ? `${per}${g.unit.startsWith('%') ? '' : ' '}${g.unit}` : g.unit.replace(/s$/, '')) : (per !== 1 ? `${per} ${by.key === 'year' ? 'years' : 'units'}` : by.key === 'year' ? 'year' : 'unit');
  const dp = Math.abs(g.est * k) < 0.1 ? 3 : 2, fx = x => (x == null ? '' : (x * k).toFixed(dp).replace('-', '−'));
  const sig = sigOf(g.p);
  const answer = `Does the change differ with ${by.label.toLowerCase()}? Slope ${fx(g.est)} (${fx(g.lo)} to ${fx(g.hi)}) per ${unit}, ${pEq(g.p)}. R² ${g.r2 == null ? 'not estimable' : `${Math.round(100 * g.r2)}%`}: the share of the differences between trials it explains.`;
  const counts = `${g.k_trials} trials, ${g.k_outcomes} outcomes${g.k_novalue ? `; ${g.k_novalue} ${g.k_novalue === 1 ? 'trial has' : 'trials have'} no value and ${g.k_novalue === 1 ? 'is' : 'are'} left out` : ''}${g.own ? '; the plan\'s meta-regression term, as in the cited run' : ''}.`;
  return `<section class="syn-sec syn-explore-sec" id="syn-explore-regression">${note}<p class="syn-explore-answer"${sig ? ` data-sig="${sig}"` : ''}>${esc(answer)}${sig ? sigMark(sig) : ''}</p>
    <p class="meta">${esc(counts)}</p>${methodHtml(exploreMethod(a))}<div class="chart-svg" id="syn-explore-bubble"></div></section>`;
}
function drawBubble(el, a, by) {
  const host = el.querySelector('#syn-explore-bubble'), g = a.regression;
  if (!host || !g?.points.length) return;
  const wMax = Math.max(...g.points.map(p => 1 / p.vi)), x0 = g.line[0]?.x, x1 = g.line[g.line.length - 1]?.x;
  const at = (x, k) => { const L = g.line; let i = L.findIndex(p => p.x >= x); if (i <= 0) return L[0][k]; const p = L[i - 1], s = L[i]; return p[k] + (s[k] - p[k]) * (x - p.x) / (s.x - p.x || 1); };
  const xs = g.step !== 1 ? (v => v * g.step) : (v => v);
  const unitText = g.unit ? `, ${g.unit}` : '';
  const points = g.points.map(p => ({ x: xs(p.x), y: p.yi, weight: (1 / p.vi) / wMax, label: p.trial, text: `${p.trial}${p.slot ? `, ${p.slot}` : ''}: ${by.label.toLowerCase()} ${f2(xs(p.x))}${g.unit ? ` ${g.unit}` : ''}, SMCR ${f2(p.yi)}`,
    attrs: p.paperId ? { 'data-chart-ids': p.paperId } : {} }));
  const line = g.line.length ? { at: x => at(x / (g.step || 1), 'est'), band: x => [at(x / (g.step || 1), 'lo'), at(x / (g.step || 1), 'hi')], from: xs(x0), to: xs(x1) } : null;
  const width = Math.max(320, Math.round(host.getBoundingClientRect?.().width || 0) || 640);
  host.innerHTML = sanitizeSvg(scatterChart(points, { width, height: Math.max(220, Math.min(360, Math.round(width * 0.45))), title: `SMCR by ${by.label.toLowerCase()}`, xLabel: `${by.label}${unitText}`, yLabel: 'Sham SMCR', line, ref: 0, fmtY: f2 }));
}



/** A level's forest heading (the forest's group is its printed name). */
const levelText = (r, a, level) => { const x = [...a.levels, ...a.left].find(l => l.level === level); return x ? nameOf(r, x) : levelLabel(r.plan, level); };
/** The forest's focus in words, with a way back to every group. */
function focusText(r) {
  if (!focus.levels.length) return '';
  return `Showing ${focus.levels.map(l => levelLabel(r.plan, l)).join(' and ')} only.`;
}
/** The kinds of question the rows can be asked: the responders (a percent, the run's GLMM) are only split or compared. */
const kindsOf = () => EXPLORE_KINDS.filter(k => q.set !== 'responders' || k.key === 'split' || k.key === 'sets');
const notPooledText = (p, mt) => `Not pooled: ${p.k_trials} ${p.k_trials === 1 ? 'trial' : 'trials'}, ${mt} needed`;
let ctxOpen = null, ctxNow = null;
let groupsShown = new Map();   // the shown split's groups by level: their names and trials, for the Details pane
const picked = { key: '', level: '', page: 1 };   // the group whose trials the Details pane lists, for the question it was picked in
const PANE_PAGE = 10;
let panePeek = null;   // the Details pane's state for the picked group (lib/row-sources.mjs)

/** A difference's two groups (a pair row or a matrix cell, "a|b") are picked together: the Details pane lists both groups' trials. */
const pickGroups = pair => { picked.key = questionKey(); picked.level = String(pair); picked.page = 1; };
const pickedLevels = () => (picked.key === questionKey() ? picked.level.split('|').filter(l => groupsShown.has(l)) : []);
/** The pane's key for the shell's details paging: the picked group (or pair), or nothing. */
export const selected = () => (pickedLevels().length ? `explore:${picked.level}` : '');

/** The Details pane: the picked group's trials, paged, each opening its study as every study list does (lib/figure-drill.mjs). */
export function inspect(ctx) {
  const levels = pickedLevels();
  if (!levels.length) return methodPane();
  // a pair's two groups as one list, each trial's line naming its group
  const groups = levels.map(l => groupsShown.get(l)), g = groups.length === 1 ? groups[0] : { name: groups.map(x => x.name).join(' and ') };
  const all = groups.flatMap(x => x.trials().map(t => (groups.length > 1 ? { ...t, items: [`${x.name}: ${t.items.join('; ')}`] } : t)));
  const papers = new Map((get().papers || []).map(p => [p.id, p]));
  // trials of the project's records: each with the values its rows used and their proofs (lib/row-sources.mjs, plan §2 "A row in Details")
  const rs = rowSources.module();
  if (rs && all.length && all.every(t => papers.has(t.paperId))) {
    // one peek per picked group, so its page, the trials opened and their Show more outlive a redraw
    const key = `${questionKey()}|${picked.level}`;
    if (panePeek?.key !== key) panePeek = { key, opened: new Set(), more: new Map() };
    // a trial in both groups of a pair: its cells and its lines together
    const keys = new Map(), notes = new Map();
    for (const x of all) { keys.set(x.paperId, new Set([...(keys.get(x.paperId) || []), ...x.keys])); notes.set(x.paperId, [notes.get(x.paperId), x.items.join('; ')].filter(Boolean).join('; ')); }
    const peek = Object.assign(panePeek, { label: g.name, ids: all.map(t => t.paperId), keys, notes, page: picked.page, size: PANE_PAGE });
    return [rs.rowSourcesSection(peek, ctx, { redraw: () => { picked.page = peek.page; ctx.refreshDetails?.(); } }), ...methodPane()];
  }
  const shown = pageOf(all, picked.page, PANE_PAGE);
  const rows = shown.items.map(t => studyRow(papers.get(t.paperId) || null, { id: t.paperId || '', label: t.trial, detail: [esc(t.items.join('; '))], more: false }));
  return [{ title: g.name, meta: `${all.length} ${all.length === 1 ? 'trial' : 'trials'}`,
    html: `${studyList({ id: 'syn-explore-trials', label: `Trials: ${g.name}`, rows, empty: '<p class="meta">No rows</p>' })}${pager({ id: 'syn-explore-trials-pages', page: shown.page, pages: shown.pages, total: all.length, size: PANE_PAGE, label: 'trials' })}`,
    wire: el => {
      // the Library shows the study at its next draw (lib/arrive.mjs): a lib module does not reach into a view; the Summary page has no Library
      const library = ctx.go ? async id => { (await import('./arrive.mjs')).noteStudyLanding(id); ctx.go('library'); } : () => {};
      wireStudyRows(el, { open: (id, o) => (ctx.openStudy ? ctx.openStudy(id, o) : ctxOpen?.(id)), library });
      wirePager(el, 'syn-explore-trials-pages', n => { picked.page = n; ctx.refreshDetails?.(); });
    } }, ...methodPane()];
}

/** The Details pane's method of the answer shown: its line's detail and the references, in full. */
let shownAnswer = null;
function methodPane() {
  if (!shownAnswer) return [];
  const parts = [exploreMethod(shownAnswer), ...(shownAnswer.kind === 'number' ? [medianSplitMethod(shownAnswer)] : []), ...(shownAnswer.pairs?.length ? [pairwiseMethod()] : [])];
  const refs = [...new Set(parts.flatMap(x => x.refs))].map(k => METHOD_REFS[k]).filter(Boolean);
  return [{ title: 'Method', meta: '', html: `${parts.map(x => `<p>${esc(x.detail)}</p>`).join('')}${refs.length ? `<p class="meta">${refs.map(esc).join('<br>')}</p>` : ''}` }];
}
const flagText = t => [t.outlier ? 'Outlying' : '', t.influential ? (t.outlier ? 'influential' : 'Influential') : ''].filter(Boolean).join(', ');
/** Leave one out, small-study effects, cumulative by year and compare row sets, each in the view that suits it. */
function kindHtml(r, a) {
  const mt = r.plan.minTrials ?? 3, notes = [narrowedText(r, a), a.posthoc ? 'Post hoc, exploratory: not in the registered plan.' : ''].filter(Boolean);
  const note = notes.length ? `<p class="meta" id="syn-explore-note">${esc(notes.join(' '))}</p>` : '';
  const sec = (html, id = '') => `<section class="syn-sec syn-explore-sec"${id ? ` id="${id}"` : ''}>${note}${html}${methodHtml(exploreMethod(a))}</section>`;
  const est = p => (p?.est == null ? notPooledText(p || { k_trials: 0 }, mt) : ci(p.est, p.ci_lo, p.ci_hi));
  const openStudy = id => ctxOpen?.(id);
  const col = (key, label, sort, cell, more = {}) => ({ key, label, cellCls: 'syn-res-num', sort, cell, ...more });
  if (a.kind === 'loo') {
    const changes = a.trials.filter(t => t.changes), range = axisRange([{ plot: plotOf(a.pool) }, ...a.trials.map(t => ({ plot: plotOf(t.pool) }))]);
    const lead = `Leaving out any one trial, the pool runs from ${f2(a.range?.[0])} to ${f2(a.range?.[1])} (all ${a.k_trials} trials: ${est(a.pool)}). `
      + (changes.length ? `${changes.length} ${changes.length === 1 ? 'trial changes' : 'trials change'} whether p < 0.05: ${changes.map(t => t.trial).join(', ')}.` : 'No single trial changes whether p < 0.05.')
      + (a.influence ? ` Outlying: ${a.influence.outliers.join(', ') || 'none'}; influential: ${a.influence.influential.join(', ') || 'none'}.` : '');
    const all = { trial: `All ${a.k_trials} trials`, pool: a.pool, delta: null, k_outcomes: 0, all: true };
    const table = dataTable({ id: 'syn-explore-kind-table', label: 'Leave one trial out', cls: 'cl syn-results syn-change-table', columns: [
      { key: 'trial', label: 'Trial left out', cls: 'syn-c-title', cellCls: 'syn-res-title', hideable: false, cell: t => esc(t.trial), sort: t => t.trial },
      { key: 'plot', label: '', cls: 'syn-c-plot', cellCls: 'syn-res-plot', sortable: false, hideable: false, cell: t => poolPlot(plotOf(t.pool), range), text: () => '' },
      col('est', 'SMCR without it (95% CI)', t => t.pool.est, t => `<strong>${esc(est(t.pool))}</strong>`, { text: t => est(t.pool) }),
      col('p', 'p vs no change', t => t.pool.p, t => esc(pT(t.pool.p)), { sig: t => sigOf(t.pool.p) }),
      col('delta', 'Change from all', t => t.delta, t => esc(f2(t.delta)), { title: 'The pool without the trial minus the pool of all' }),
      col('changes', 'Changes p < 0.05', t => (t.all ? '' : t.changes ? 'Yes' : 'No'), t => (t.all ? '' : t.changes ? '<strong>Yes</strong>' : 'No')),
      col('outcomes', 'Outcomes left out', t => t.k_outcomes, t => (t.all ? '' : String(t.k_outcomes))),
      // each trial's influence (lib/change-explore.mjs): Cook's distance, and whether it is outlying or influential
      ...(a.influence ? [col('cook', 'Cook\'s distance', t => t.cook, t => esc(t.cook == null ? '' : t.cook.toFixed(3)), { title: `Influential above 4 / ${a.k_trials}` }),
        col('flag', 'Flag', t => (t.outlier ? 2 : 0) + (t.influential ? 1 : 0), t => esc(flagText(t)), { text: flagText, title: 'Outlying: studentized residual with Bonferroni p below 0.05; influential: Cook\'s distance above 4 / trials' })] : [])],
      rows: [{ data: all, pinned: true }, ...a.trials.map(t => ({ data: t, open: t.paperId, title: `Without ${t.trial}: ${est(t.pool)}, p ${pT(t.pool.p)}, change ${f2(t.delta)}` }))],
      onRow: id => id && openStudy(id) });
    return sec(`<p class="syn-explore-answer">${esc(lead)}</p>${table}${sigLegend({ adjust: '' })}`);
  }
  if (a.kind === 'egger') {
    const lines = a.tests.map(t => {
      const sg = sigOf(t.p), words = t.est == null ? `${t.test}: not estimable on these rows.` : `${t.test}: slope ${ci(t.est, t.lo, t.hi)}, ${pEq(t.p)}; ${t.k_trials} trials, ${t.k_outcomes} outcomes.`;
      return `<p class="${t.key === 'sei_mod' ? 'syn-explore-answer' : 'meta'}"${sg ? ` data-sig="${sg}"` : ''}>${esc(words)}${sg ? sigMark(sg) : ''}</p>`;
    }).join('');
    const lead = `Are small trials different? ${a.assessed ? '' : `Only ${a.k_trials} trials: the plan assesses small-study effects from 10. `}A slope away from zero means smaller trials report different changes.`;
    return sec(`<p class="syn-explore-answer">${esc(lead)}</p>${lines}<div class="chart-svg" id="syn-explore-funnel"></div>`, 'syn-explore-egger');
  }
  if (a.kind === 'cumulative') {
    const range = axisRange(a.steps.map(t => ({ plot: plotOf(t.pool) }))), last = a.steps[a.steps.length - 1];
    const lead = a.steps.length ? `Adding trials by publication year, the pool reaches ${est(last.pool)} with ${last.k_trials} trials in ${last.year}. The first ${a.first.length} trials (${a.first.join(', ')}) are pooled with the next.` : 'Too few trials with a year to pool.';
    const table = dataTable({ id: 'syn-explore-kind-table', label: 'Cumulative by year', cls: 'cl syn-results syn-change-table', columns: [
      { key: 'trial', label: 'Trial added', cls: 'syn-c-title', cellCls: 'syn-res-title', hideable: false, cell: t => esc(t.trial), sort: t => t.trial },
      col('year', 'Year', t => t.year, t => String(t.year)),
      { key: 'plot', label: '', cls: 'syn-c-plot', cellCls: 'syn-res-plot', sortable: false, hideable: false, cell: t => poolPlot(plotOf(t.pool), range), text: () => '' },
      col('est', 'SMCR so far (95% CI)', t => t.pool.est, t => `<strong>${esc(est(t.pool))}</strong>`, { text: t => est(t.pool) }),
      col('p', 'p vs no change', t => t.pool.p, t => esc(pT(t.pool.p)), { sig: t => sigOf(t.pool.p) }),
      col('trials', 'Trials', t => t.k_trials, t => String(t.k_trials)), col('outcomes', 'Outcomes', t => t.k_outcomes, t => String(t.k_outcomes))],
      rows: a.steps.map(t => ({ data: t, open: t.paperId, title: `${t.trial} (${t.year}) added: ${est(t.pool)} from ${t.k_trials} trials` })), onRow: id => id && openStudy(id) });
    const noYear = a.no_year.length ? `<p class="meta">${esc(`${a.no_year.length} ${a.no_year.length === 1 ? 'trial has' : 'trials have'} no year and ${a.no_year.length === 1 ? 'is' : 'are'} not added: ${a.no_year.join(', ')}.`)}</p>` : '';
    return sec(`<p class="syn-explore-answer">${esc(lead)}</p>${noYear}${table}${sigLegend({ adjust: '' })}`);
  }
  // sets: each set of rows asked the same narrowing, unsplit; the responders are a percent, read beside the others
  const smcr = a.sets.filter(x => x.kind !== 'responders'), range = axisRange(smcr.map(x => ({ plot: plotOf(x.a.pool) })));
  const estOf = x => (x.kind === 'responders' ? (x.a.pool.est == null ? notPooledText(x.a.pool, mt) : `${f1(x.a.pool.est)}% (${f1(x.a.pool.ci_lo)} to ${f1(x.a.pool.ci_hi)})`) : est(x.a.pool));
  const table = dataTable({ id: 'syn-explore-kind-table', label: 'Compare row sets', cls: 'cl syn-results syn-change-table', columns: [
    { key: 'set', label: 'Rows', cls: 'syn-c-title', cellCls: 'syn-res-title', hideable: false, cell: x => esc(x.label), sort: x => x.label },
    { key: 'plot', label: '', cls: 'syn-c-plot', cellCls: 'syn-res-plot', sortable: false, hideable: false, cell: x => (x.kind === 'responders' ? '' : poolPlot(plotOf(x.a.pool), range)), text: () => '' },
    col('est', 'Estimate (95% CI)', x => (x.kind === 'responders' ? null : x.a.pool.est), x => `<strong>${esc(estOf(x))}</strong>`, { text: estOf }),
    { key: 'scale', label: 'Scale', sort: x => x.kind, cell: x => (x.kind === 'responders' ? 'Responders, %' : 'SMCR') },
    col('p', 'p vs no change', x => (x.kind === 'responders' ? null : x.a.pool.p), x => esc(x.kind === 'responders' ? '' : pT(x.a.pool.p)), { sig: x => (x.kind === 'responders' ? null : sigOf(x.a.pool.p)) }),
    col('trials', 'Trials', x => x.a.k_trials, x => String(x.a.k_trials)), col('outcomes', 'Outcomes or arms', x => x.a.k_outcomes, x => String(x.a.k_outcomes))],
    rows: a.sets.map(x => ({ data: x, title: `${x.label}: ${estOf(x)}` })) });
  return sec(`<p class="syn-explore-answer">${esc('The same question asked of each set of rows. The sets share trials, so they are read side by side, not tested against each other.')}</p>${table}${sigLegend({ adjust: '' })}`);
}
/** The funnel of the rows a small-study question keeps: each outcome at its SMCR and SE, the pool and its 95% region; a point opens its study. */
function drawFunnel(el, a) {
  const host = el.querySelector('#syn-explore-funnel'); if (!host || !a.points?.length || a.pool.est == null) return;
  const seMax = Math.max(...a.points.map(p => p.se)) * 1.05, Z = 1.959964, mu = a.pool.est;
  const width = Math.min(640, Math.max(320, Math.round(host.getBoundingClientRect?.().width || 0) || 640));
  host.innerHTML = sanitizeSvg(funnelChart({ points: a.points.map(p => ({ y: p.y, se: p.se })), mu, seMax, left: [mu - Z * seMax, seMax], right: [mu + Z * seMax, seMax] },
    { width, height: Math.round(width * 0.62), title: 'Funnel plot', xLabel: 'Sham SMCR', labels: a.points.map(p => `${p.trial}${p.slot ? `, ${p.slot}` : ''}`), fmtX: f2,
      attrsOf: i => (a.points[i].paperId ? { 'data-chart-ids': a.points[i].paperId } : {}) }));
}

let drawAgain = null;   // the page's draw, for a press inside a table (a row's title, a matrix cell) that asks the forest for some groups

/** The answer: what the question narrows and whether it is post hoc, then the test, the table and the differences, or a number's slope. */
function answerHtml(r, a) {
  const by = r.columns.find(c => c.key === q.by), number = a.kind === 'number';
  const kept = q.set === 'primary' && (keepOf(q, r.prim, r.plan, a)?.why?.startsWith('Kept') || (q.by && keptSplit(r.plan, q.by)));
  const notes = [narrowedText(r, a), a.posthoc ? `Post hoc, exploratory: not in the registered plan.${kept ? ' Kept in the plan as a post hoc analysis.' : ''}` : ''].filter(Boolean);
  const anySig = [...(q.set === 'responders' ? [] : [a.pool, ...a.levels.map(l => l.pool)].map(p => p?.p))].some(p => p != null && p < 0.05);
  const table = levelsTable(r, a, by);
  const legend = anySig ? sigLegend({ adjust: a.levels.length > 1 ? "Holm's adjustment" : '' }) : '';   // the differences carry their own (pairsHtml)
  const note = notes.length ? `<p class="meta" id="syn-explore-note">${esc(notes.join(' '))}</p>` : '';
  if (!number) return `<section class="syn-sec syn-explore-sec">${note}${testsHtml(r, a, by)}${table}${legend}${methodHtml(exploreMethod({ ...a, test: null }))}</section>${pairsHtml(r, a)}`;
  return `${regressionHtml(r, a, by, note)}
    <section class="syn-sec syn-explore-sec"><h3>Two groups at the median</h3>${testsHtml(r, a, by)}${table}${legend}${methodHtml(medianSplitMethod({ ...a, test: null }))}</section>${pairsHtml(r, a)}`;

}

/** Before a split is chosen: the fields the rows can be asked about, one press each, in the groups a researcher reads them by. */
function startHtml(r) {
  const LEVELS = 6;
  const detail = c => (c.kind === 'number' ? `Number${c.unit ? `, ${c.unit}` : ''}: meta-regression (slope, R²) and two groups at the median`
    : `${c.parent ? `Within ${(r.columns.find(x => x.key === c.parent)?.label || 'class').toLowerCase()}. ` : ''}Trials: ${[...c.levels].sort((x, y) => levelLabel(r.plan, x.level).localeCompare(levelLabel(r.plan, y.level))).slice(0, LEVELS).map(l => `${levelLabel(r.plan, l.level)} ${l.k}`).join(', ')}${c.levels.length > LEVELS ? `, ${c.levels.length - LEVELS} more` : ''}`);
  const row = c => uiRow({ attrs: { 'data-explore-field': c.key },
    main: { html: `<button type="button" class="tk-text" data-explore-ask="${esc(c.key)}">${esc(c.label)}</button>`, wrap: true, detail: [esc(detail(c))] } });
  return `<div id="syn-explore-start">${FIELD_GROUPS.map(([g, title]) => {
    const cs = splitColumns(r.columns).filter(c => c.group === g); if (!cs.length) return '';
    const head = g === 'planned' ? title : `${title}, post hoc`;
    return `<section class="syn-sec syn-explore-sec" data-explore-group="${g}"><h3>${esc(head)}</h3>${uiList({ id: `syn-explore-${g}`, label: head, rows: cs.map(row) })}</section>`;
  }).join('')}</div>`;
}

function barHtml(r, a = null) {
  const narrowed = Object.values(q.only).some(v => v.length) || q.without.length || q.by || q.kind !== 'split';
  // an answer the plan can hold is kept as a post hoc subgroup or sensitivity set (lib/change-file.mjs keep_post_hoc); never in a view-only project
  const keep = a && !ctxNow?.readOnly && !viewOnly() && q.set === 'primary' && q.kind === 'split' ? keepOf(q, r.prim, r.plan, a)?.change : null;
  return uiBar({ kind: 'tools', label: 'Explore', id: 'syn-explore-bar',
    filters: [{ type: 'select', id: 'syn-explore-kind', label: 'Analysis', options: kindsOf().map(k => [k.key, k.label]), value: q.kind },
      ...(r.offered.length > 1 && q.kind !== 'sets' ? [{ type: 'select', id: 'syn-explore-set', label: 'Rows', options: r.offered.map(d => [d.key, d.label]), value: q.set }] : []),
      ...(q.kind === 'split' ? [{ type: 'select', id: 'syn-explore-by', label: 'Split by', options: [['', 'No split'], ...splitColumns(r.columns).map(c => [c.key, c.label])], value: q.by }] : [])],
    actions: [{ id: 'syn-explore-only', label: 'Keep only', icon: 'filter', menu: true }, { id: 'syn-explore-without', label: 'Leave out', icon: 'minus', menu: true },
      ...(q.kind === 'split' ? [{ id: 'syn-explore-copy', label: 'Copy table', icon: 'copy' }] : [])],
    overflow: [...(keep ? [{ id: 'syn-explore-keep', label: keep.subgroup ? 'Keep as a post hoc subgroup' : 'Keep as a post hoc sensitivity set' }] : []),
      ...(q.kind === 'split' ? [{ id: 'syn-explore-save', label: 'Download table' }] : []),
      ...(narrowed ? [{ id: 'syn-explore-reset', label: 'Clear the question' }] : [])] });
}

export async function renderExplore(el, ctx) {
  // the Summary page hands its own rows (ctx.inputs, made at export: lib/results-explore.mjs explorePart) and keeps nothing (ctx.readOnly)
  const s = ctx.inputs ? null : get();
  let inputs = ctx.inputs || changeInputsKnown(s);
  if (!inputs) {
    el.innerHTML = `<div class="syn-page" role="status">${emptyState({ icon: 'clock', title: 'Reading the rows' })}</div>`;
    // read on demand: the Summary page, which hands its own rows, carries neither this nor the change file's ops (app/results-viewer-build.mjs)
    try { inputs = await (await import('./change-run.mjs')).changeInputsInParts(s); } catch (err) { el.innerHTML = emptyState({ icon: 'warn', title: 'The rows could not be read', detail: String(err?.message || err).slice(0, 200) }); return; }
    if (el.isConnected === false) return;
    if (!inputs) inputs = changeInputs(get());   // the project changed while its rows were read: read as it is now
  }
  let r = inputs && primaryRows(inputs);
  if (!r?.prim?.length) { el.innerHTML = emptyState({ icon: 'matrix', title: 'The primary analysis has no rows to explore' }); return; }
  // the answer is drawn when it is in; meanwhile the page keeps what it shows (marked busy), or says it is answering. An answer that comes
  // after the question or the rows changed is kept for that question and not drawn.
  ctxNow = ctx;
  if (!ctx.readOnly && !rowSources.ready()) rowSources.ensure().then(() => ctx.refreshDetails?.(), () => {});
  ctxOpen = id => (ctx.openStudyResults ? ctx.openStudyResults('extraction', id) : document.dispatchEvent(new CustomEvent('lykos:open-study', { detail: { id } })));
  const draw = () => {
    drawAgain = () => draw();
    const got = answer(r, inputs);
    // while the worker answers, the page's loading line runs (after the page's own draw has ended, which takes the line down)
    const line = on => queueMicrotask(() => pageProgress(document.getElementById('split'), on));
    if (got.pending) {
      line(true);
      const page = el.querySelector('#syn-explore');
      if (page) page.setAttribute('aria-busy', 'true');
      else el.innerHTML = `<div class="syn-page" role="status">${emptyState({ icon: 'clock', title: 'Answering' })}</div>`;
      const asked = questionKey(), rows = r.key;
      return got.pending.then(() => (el.isConnected !== false && questionKey() === asked && r.key === rows ? draw() : undefined));
    }
    if (got.error) { line(false); el.innerHTML = `<div class="syn-page syn-change">${barHtml(r)}<p class="note" role="status">${esc(`This question could not be answered: ${got.error?.message || got.error}`)}</p></div>`; wire(null); return; }
    const a = got.value;
    shownAnswer = a;
    line(false);
    const y = el.scrollTop;
    if (focus.key !== questionKey()) { focus.key = questionKey(); focus.levels = []; }
    if (q.kind !== 'split') {
      el.innerHTML = `<div class="syn-page syn-change" id="syn-explore">${barHtml(r, a)}${kindHtml(r, a)}</div>`;
      wireDataTable(el, 'syn-explore-kind-table', { say: ctx.say });
      if (a.kind === 'egger') drawFunnel(el, a);
      el.scrollTop = y; wire(a); return;
    }
    const sx = el.querySelector?.('#syn-explore-matrix')?.parentElement?.scrollLeft || 0;   // a pressed cell keeps the matrix where it was scrolled
    el.innerHTML = `<div class="syn-page syn-change" id="syn-explore">${barHtml(r, a)}${answerHtml(r, a)}${q.by ? '' : startHtml(r)}${forestSection(`${r.key}|${questionKey()}`, focusText(r))}</div>`;
    for (const id of ['syn-explore-table', 'syn-explore-pairs']) wireDataTable(el, id, { say: ctx.say });
    if (a.kind === 'number') drawBubble(el, a, r.columns.find(c => c.key === q.by));
    // the forest of the same answer: its diamonds are the table's pools (lib/explore-forest.mjs); a row's press shows its group
    drawForest(el, r.prim, a, { only: q.only, without: q.without, plan: r.plan, focus: focus.levels.map(l => levelText(r, a, l)),
      open: id => (ctx.openStudyResults ? ctx.openStudyResults('extraction', id) : document.dispatchEvent(new CustomEvent('lykos:open-study', { detail: { id } }))) });
    const mx = sx && el.querySelector?.('#syn-explore-matrix')?.parentElement; if (mx) mx.scrollLeft = sx;
    el.scrollTop = y; wire(a);
  };
  // the trials the question still holds (and those already left out): one outside the kept levels is not offered
  const kept = x => Object.entries(q.only).every(([k, v]) => !v.length || v.includes(levelOf(x, k)));
  const toggle = (list, v) => { const i = list.indexOf(v); if (i < 0) list.push(v); else list.splice(i, 1); };
  const wire = a => {
    el.querySelector('#syn-explore-by')?.addEventListener('change', e => { q.by = e.target.value; draw(); });
    el.querySelector('#syn-explore-kind')?.addEventListener('change', e => { q.kind = e.target.value; if (q.set === 'responders' && q.kind !== 'split' && q.kind !== 'sets') q.set = 'primary'; r = primaryRows(inputs); el.scrollTop = 0; draw(); });
    // another set of rows: its fields and trials are read again (primaryRows drops a field or a trial it does not have)
    el.querySelector('#syn-explore-set')?.addEventListener('change', e => { q.set = e.target.value; if (q.set === 'responders' && !kindsOf().some(k => k.key === q.kind)) q.kind = 'split'; r = primaryRows(inputs); el.scrollTop = 0; draw(); });
    // the menus stay open for several picks (lib/menu.mjs `keep` rows and `refresh`): each pick asks the new question and the rows are
    // drawn again in place with their marks and counts; the bar drawn again keeps the menu on the new button (the same id)
    const onlyItems = () => r.columns.filter(c => c.kind === 'factor').map(c => ({ label: c.label, meta: q.only[c.key]?.length ? String(q.only[c.key].length) : '',
      submenu: c.levels.map(l => ({ label: levelLabel(r.plan, l.level), meta: String(l.k), keep: true, checked: !!q.only[c.key]?.includes(l.level), run: () => { toggle(q.only[c.key] ||= [], l.level); draw(); } })) }));
    const withoutItems = () => [...new Set([...q.without, ...r.prim.filter(kept).map(x => x.trial)])].sort((x, y) => x.localeCompare(y))
      .map(t => ({ label: t, keep: true, checked: q.without.includes(t), run: () => { toggle(q.without, t); draw(); } }));
    const only = el.querySelector('#syn-explore-only');
    if (only) only.onclick = () => showMenu(only, onlyItems(), { minWidth: 220, refresh: onlyItems });
    const without = el.querySelector('#syn-explore-without');
    if (without) without.onclick = () => showMenu(without, withoutItems(), { minWidth: 220, refresh: withoutItems });
    const copy = el.querySelector('#syn-explore-copy');
    if (copy) copy.onclick = async () => { if (!a) return;
      const text = [q.set !== 'primary' ? `Rows: ${r.set.label}` : '', narrowedText(r, a), methodText(exploreMethod(a)), a.pairs?.length ? methodText(pairwiseMethod()) : '', exploreTsv(a, { label: r.columns.find(c => c.key === q.by)?.label || '', plan: r.plan })].filter(Boolean).join('\n');
      try { await navigator.clipboard.writeText(text); ctx.say?.('Table copied'); } catch { ctx.say?.('The table could not be copied'); } };
    const save = el.querySelector('#syn-explore-save');
    if (save) save.onclick = () => {
      // a data: URL, not a blob: the Summary page (plan §4.15j) asks for no blob, and a table is small
      const d = document.createElement('a');
      d.href = `data:text/tab-separated-values;charset=utf-8,${encodeURIComponent(tableSpec('syn-explore-table') ? tableTsv(tableSpec('syn-explore-table')) : '')}`;
      d.download = `Explore ${r.columns.find(c => c.key === q.by)?.label || r.set.label}.tsv`.replace(/[^\w .-]+/g, ''); document.body.appendChild(d); d.click(); d.remove(); };
    el.querySelector('#syn-explore-pairs-view')?.addEventListener('change', e => { showPairsAs(e.target.value); draw(); });
    // a cell's full value shows in the line under the matrix while it is pointed at or focused; the pressed pair stays there after
    const read = el.querySelector('#syn-explore-pair-read'), rest = read?.textContent;
    for (const b of el.querySelectorAll('[data-explore-pair]')) {
      b.onclick = () => { focus.key = questionKey(); focus.levels = b.dataset.explorePair.split('|'); pickGroups(b.dataset.explorePair); draw(); ctxNow?.showDetails?.(); ctxNow?.refreshDetails?.(); };
      if (read) { b.onmouseenter = b.onfocus = () => { read.textContent = b.dataset.full; }; b.onmouseleave = b.onblur = () => { read.textContent = rest; }; }
    }
    el.querySelector('#syn-explore-forest-all')?.addEventListener('click', () => { focus.levels = []; draw(); });
    for (const b of el.querySelectorAll('[data-explore-ask]')) b.onclick = () => { q.by = b.dataset.exploreAsk; el.scrollTop = 0; draw(); };
    el.querySelector('#syn-explore-reset')?.addEventListener('click', () => { q.kind = 'split'; q.by = ''; q.only = {}; q.without = []; draw(); });
    el.querySelector('#syn-explore-keep')?.addEventListener('click', async () => {
      const change = a && keepOf(q, r.prim, r.plan, a)?.change;
      if (!change || ctxNow?.readOnly || viewOnly()) return;
      const { CHANGE_FILE_OPS } = await import('./change-file.mjs');
      let error = null;
      // the op itself, in place: a whole copy of the project (applyChanges) would clone every section to add one entry to the plan
      update(st => { try { CHANGE_FILE_OPS.keep_post_hoc.does(st, change); } catch (e) { error = e.message; } return st; },
        { label: change.subgroup ? 'Keep a post hoc subgroup' : 'Keep a post hoc sensitivity set' });
      // the page's own copy of the plan takes the entry too (the op on it: it assigns new lists, so the store's are not touched), so the bar
      // drops Keep and the note says kept at once, while the change model reads the new plan behind it
      if (!error) { try { CHANGE_FILE_OPS.keep_post_hoc.does({ synthesis: { change: r.plan } }, change); } catch { /* the store has it: the next read of the rows shows it */ } draw(); }
      ctx.say?.(error ? `Not kept: ${error}` : 'Kept in the plan, marked post hoc');
    });
  };
  await draw();
}
/** For tests, the palette and the help pages: sets the question the page opens on. */
/** The differences shown as a list or a matrix (the bar's Show as; a test sets it before drawing). */
export function showPairsAs(view) { pairsView = view === 'matrix' ? 'matrix' : 'list'; }
export function ask({ set = 'primary', kind = 'split', by = '', only = {}, without = [] } = {}) { q.set = set; q.kind = kind; q.by = by; q.only = structuredClone(only); q.without = [...without]; }
