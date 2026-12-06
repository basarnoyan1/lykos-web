// Moved from views/presentation-explore.mjs (which re-exports it) on 30 Nov 2026, so the summary page's Slides draws the same answers.
// A slide that asks a question of Syntheses › Explore (docs/Explore_And_Help.md) and draws its answer live, with the app's own components:
// the results table (lib/data-table.mjs) and the change forest (lib/output-charts.mjs forestSvg), as the Explore page draws them. The owner,
// 28 Nov 2026: every table and figure of a deck is made by the app from the record, never a pasted picture or a typed table, so it follows
// the theme, sorts, marks its p values and moves with the run. The question is kept in the block's source key (exploreKey); the answer is
// asked of Explore's worker (lib/explore-run.mjs) on the rows of the current run, so a new run redraws every such slide.
//   { set, by, merge: { "New level": [levels] }, only, without, cut, versus: { field, level, other }, show: 'forest' | 'levels' | 'pairs' | 'matrix' | 'trials' | 'power' | 'power-forest'
//     | 'loo' | 'cumulative' | 'cumulative-forest' | 'sensitivity' | 'moderators' | 'sham-active' | 'certainty' }
// 'loo' is each trial left out with its influence (Cook's distance, DFBETAS, studentized residual); 'cumulative' the pool as trials are
// added by publication year, as a table or a forest. Both read the rows the question keeps (only, without), unsplit.
// 'sensitivity', 'moderators', 'sham-active' and 'certainty' are the post hoc gap analyses (lib/change-gaps.mjs) on the primary rows:
//   moderators: { terms: [{ code, title, unit?, per?, ref?, var? | column + when? | log2: 'n' | versus: { field, level, other } }], perm }
//     (column: a number of the rows' extraction table, `when: { column, in }` keeps a trial only when another column reads one of `in`);
//   sham-active: { subsets: [{ label, only?, flagged?: false }] }; certainty: { fields: [[title, field]], flagged }.
// 'power' and 'power-forest' ask no split: each univariable moderator of the plan fitted on the rows (lib/change-moderators.mjs, the run's
// model), each coefficient with the contrast a two-sided 5% test would detect with 80% power on its CR2 df, never observed power.
// `versus` asks one level of a field against the rest ("neuropathic pain against all other indications"), as a split of two groups.
import { changeInputsKnown, changeInputs } from './change-records.mjs';
import { exploreSoon, gapsSoon } from './explore-run.mjs';
import { GAP_SHOWS } from './change-gaps.mjs';
import { changeRowsConfig } from './change-rows.mjs';
import { rowSetOf, exploreForest, levelOf, levelLabel, columnLabel, mergeLevels } from './change-explore.mjs';
import { forestSvg } from './output-charts.mjs';
import { sharedAxis } from './change-tables.mjs';
import { figureTokens } from './figure-style.mjs';
import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { dataTable, wireDataTable, sigOf, sigMark, sigLegend, matrixKey, tableId, TABLE_PAGE } from './data-table.mjs';
import { fitSlidePages, slideExcess, watchSlideHeight } from './slide-fit.mjs';
import { lib_ui_components$tableRegion as tableRegion, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { metaRegression } from './change-moderators.mjs';
import { qt, pt } from './dist.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { showMethod, gapMethod, methodHtml } from './method-words.mjs';
import { lib_cells$valueOf as valueOf } from "../boot.mjs";

export const EXPLORE_SHOWS = ['forest', 'levels', 'pairs', 'matrix', 'trials', 'power', 'power-forest', 'loo', 'cumulative', 'cumulative-forest', 'sensitivity', 'moderators', 'sham-active', 'certainty'];
// the shows that ask Explore another kind of question than a split (lib/change-explore.mjs EXPLORE_KINDS)
const KIND_OF = { loo: 'loo', cumulative: 'cumulative', 'cumulative-forest': 'cumulative' };
const VS = '__versus';
const FOREST_PAGE = 24;

/** The source key of a question: `explore:` and the question as JSON, so a slide keeps exactly what it asks. */
export const exploreKey = question => `explore:${encodeURIComponent(JSON.stringify(question))}`;
/** The question a source key asks, or null. */
export function exploreQuestion(key) {
  try { const q = JSON.parse(decodeURIComponent(String(key).replace(/^explore:/, ''))); return q && typeof q === 'object' ? q : null; } catch { return null; }
}

const f2 = x => (x == null || !Number.isFinite(x) ? '' : (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '−'));
const pT = p => (p == null || !Number.isFinite(p) ? '' : p < 0.001 ? '<0.001' : p.toFixed(3));
const ci = (est, lo, hi) => (est == null ? '' : `${f2(est)} (${f2(lo)} to ${f2(hi)})`);

/** The rows the question reads, with a `versus` question's two groups made a field of their own; and the field the split is by. */
export function questionRows(rows, q) {
  // a question's own grouping of the split's levels (`merge`: { "New level": [levels] }), pooled again from the rows (lib/change-explore.mjs)
  if (!q.versus?.field || q.versus.level == null) return { rows: q.by && q.merge ? mergeLevels(rows, q.by, q.merge) : rows, by: q.by || null };
  const level = String(q.versus.level), other = q.versus.other || 'All others';
  return { rows: rows.map(r => ({ ...r, [VS]: levelOf(r, q.versus.field) == null ? null : levelOf(r, q.versus.field) === level ? level : other })), by: VS };
}

/** The answer's test in one line (the slide's footnote is one plain line; its method is in the slide's notes). */
export function testLine(a, q, plan) {
  const parts = [];
  if (q.versus && a.pairs?.length === 1) {
    const c = a.pairs[0], first = c.a === String(q.versus.level);
    const est = first ? c.est : -c.est, lo = first ? c.lo : -c.hi, hi = first ? c.hi : -c.lo;
    parts.push(`${q.versus.level} minus ${(q.versus.other || 'all others').toLowerCase()}: ${ci(est, lo, hi)}, p ${pT(c.p)}`);
  } else if (a.test?.F != null) parts.push(`Test between the ${a.levels.length} groups: CR2 HTZ F(${a.test.df1}, ${f2(a.test.df2)}) = ${f2(a.test.F)}, p ${pT(a.test.p)}`);
  // a number's slope per the plan's display step (per 12 weeks), as the Explore page prints it
  const g = a.kind === 'number' ? a.regression : null;
  if (g?.est != null) {
    const per = g.display || g.step || 1, k = g.display ? g.display / (g.step || 1) : 1, unit = g.unit ? `${per !== 1 ? `${per} ` : ''}${per !== 1 ? g.unit : g.unit.replace(/s$/, '')}` : `${per} units`;
    parts.push(`slope ${f2(g.est * k)} per ${unit} (${f2(g.lo * k)} to ${f2(g.hi * k)}), p ${pT(g.p)}`);
  }
  if (a.left?.length) parts.push(`not compared (fewer than ${plan?.minTrials ?? 3} trials): ${a.left.map(l => levelLabel(plan, l.level)).join(', ')}`);
  return `${parts.join('; ')}${parts.length ? '. ' : ''}${a.posthoc ? 'Post hoc, exploratory.' : ''}`.trim();
}

// A deck drawn outside its project (tools/deck-render.mjs: a scratch project in the browser, the run's inputs made in Node from the folder)
// is handed the project's change inputs, and for the moderators the extraction values they read, so each slide runs as it runs in the app.
let given = null;
/** Hands this page a project's change inputs ({ inputs, values: { '<paper>:<table>.<column>': value }, table, answers: { '<explore: key>': gap answer } }),
 *  or null to read the open project's again. */
export function useInputs(handed) { given = handed?.inputs ? handed : null; }
/** The change inputs of `s`, the ones handed to the page if any; null when it has no change synthesis. */
async function inputsOf(s) {
  if (given) return given.inputs;
  // change-run is the app's, loaded on demand: the summary page hands its inputs and never reaches this line
  return changeInputsKnown(s) || (await (await import('./change-run.mjs')).changeInputsInParts(s)) || changeInputs(s);
}
/** One extraction value of a trial's paper for the moderators: from the values handed with the inputs, else the project's. */
function valueReader(s, plan) {
  if (given) { const table = given.table; return (paper, col) => given.values?.[`${paper}:${table}.${col}`] ?? null; }
  const table = changeRowsConfig(plan.rows || {}).table || (s.templates || [])[0]?.id;
  return (paper, col) => valueOf(s, { study: paper, column: `${table}.${col}` })?.reported ?? null;
}

/** Asks the question of the current run's rows: { a, rows, plan, by } (the answer from Explore's worker). */
export async function askExplore(s, q) {
  const inputs = await inputsOf(s);
  if (!inputs) throw Error('This project has no change syntheses to ask.');
  const set = rowSetOf(inputs, q.set || 'primary');
  if (!set?.rows?.length) throw Error('The primary analysis has no rows.');
  const { rows, by } = questionRows(set.rows, q), plan = set.plan;
  const rowsKey = `${inputs.key}|${q.set || 'primary'}${q.versus ? `|vs:${q.versus.field}=${q.versus.level}` : ''}${q.merge && q.by ? `|merge:${JSON.stringify(q.merge)}` : ''}`;
  const kind = KIND_OF[q.show] || 'split';
  const a = await exploreSoon(rows, { by: kind === 'split' ? by : null, only: q.only || {}, without: q.without || [], cut: q.cut ?? null, kind, minTrials: plan.minTrials ?? 3, plan, set: q.set || 'primary', merge: kind === 'split' && !q.versus ? q.merge || null : null }, rowsKey);
  return { a, rows, plan, by };
}

/**
 * Each univariable moderator of the plan on these rows, one row a coefficient: its estimate (CR2 95% CI), p, CR2 df, the detectable
 * contrast ((t₀.₉₇₅ + t₀.₈₀) × CR2 SE) and the power for a contrast of 0.3 and 0.5 SMCR (for a number: across the middle half of the
 * trials, its interquartile range). Below 4 CR2 df the test is not reliable (the protocol's rule): `low`.
 */
export function moderatorPower(rows, plan) {
  const out = [], terms = plan?.moderators?.terms || [];
  const powerAt = (d, se, df) => { if (!(se > 0 && df > 0)) return null; const c = qt(0.975, df), z = d / se; return 1 - pt(c - z, df) + pt(-c - z, df); };
  const quartiles = v => { const x = [...v].sort((a, b) => a - b), at = q => { const h = (x.length - 1) * q, i = Math.floor(h); return x[i] + (x[Math.min(i + 1, x.length - 1)] - x[i]) * (h - i); }; return [at(0.25), at(0.75)]; };
  for (const code of plan?.moderators?.univariable || []) {
    const t = terms.find(x => x.code === code); if (!t) continue;
    let m = null; try { m = metaRegression(rows, [t]); } catch { m = null; }
    if (!m) continue;
    const numeric = typeof rows.find(r => r[t.var] != null)?.[t.var] === 'number';
    const perTrial = new Map(); if (numeric) for (const r of rows) if (Number.isFinite(r[t.var])) perTrial.set(r.trial, r[t.var]);
    const [q1, q3] = numeric && perTrial.size ? quartiles([...perTrial.values()]) : [null, null], span = numeric ? (q3 - q1) / (t.per || 1) : 1;
    const coefs = m.coefficients.filter(x => x.term !== 'intrcpt'), named = new Set(coefs.map(c => String(c.term)));
    const ref = numeric ? null : t.ref != null ? String(t.ref) : [...new Set(rows.map(r => r[t.var]).filter(v => v != null).map(String))].find(l => !named.has(`${t.code}${l}`));
    for (const c of coefs) {
      const level = numeric ? '' : levelLabel(plan, String(c.term).slice(t.code.length));
      const ok = c.se > 0 && c.df > 0, mdd = ok ? (qt(0.975, c.df) + qt(0.8, c.df)) * c.se : null;
      out.push({ title: t.title, contrast: numeric ? (t.display?.label || (t.per ? `per ${t.per}` : 'per unit')) : `${level} against ${ref != null ? levelLabel(plan, ref).toLowerCase() : 'the reference'}`, trials: m.k_trials,
        est: c.est, lo: c.lo, hi: c.hi, p: c.p, df: c.df, mdd, low: !(c.df >= 4), power03: ok && span > 0 ? powerAt(0.3 / span, c.se, c.df) : null, power05: ok && span > 0 ? powerAt(0.5 / span, c.se, c.df) : null });
    }
  }
  return out;
}
const pct = x => (x == null || !Number.isFinite(x) ? '' : `${Math.round(100 * x)}%`);
function powerTable(id, title, list) {
  return ({ id, label: title, file: title, cls: 'ep-table presentation-data-table', noun: 'contrasts', search: false, columns: [
    { key: 'title', label: 'Moderator', hideable: false, cell: x => esc(x.title), sort: x => x.title },
    { key: 'contrast', label: 'Contrast or unit', cell: x => esc(x.contrast), sort: x => x.contrast },
    { key: 'trials', label: 'Trials', sort: x => x.trials, cell: x => String(x.trials) },
    { key: 'est', label: 'Estimate (CR2 95% CI)', sort: x => x.est, cell: x => esc(ci(x.est, x.lo, x.hi)), text: x => ci(x.est, x.lo, x.hi) },
    { key: 'p', label: 'p', sort: x => x.p, cell: x => esc(pT(x.p)), sig: x => sigOf(x.p) },
    { key: 'df', label: 'CR2 df', sort: x => x.df, cell: x => `${esc(f2(x.df))}${x.low ? ' <span class="meta">(below 4)</span>' : ''}`, text: x => f2(x.df) },
    { key: 'mdd', label: 'Detectable', title: 'The contrast a two-sided 5% test would detect with 80% power on its CR2 df', sort: x => x.mdd, cell: x => esc(f2(x.mdd)) },
    { key: 'p03', label: 'Power for 0.3', sort: x => x.power03, cell: x => esc(pct(x.power03)) },
    { key: 'p05', label: 'Power for 0.5', sort: x => x.power05, cell: x => esc(pct(x.power05)) }],
    rows: list.map(x => ({ data: x })) });
}

/**
 * Draws a results table into a slide's `host`, its p legend and the answer's line under it, at the rows the slide's height holds
 * (views/presentation-content.mjs fitSlidePages, as a slide's other tables): drawn again whole when a page is cut to fit.
 */
// the answer's method under its line (lib/method-words.mjs): one quiet caption, its detail and references on hover
const methodLine = x => methodHtml(x, 'meta presentation-answer-line presentation-method-line');
function putTable(host, spec, { legend = {}, line = '', status = false, method = null } = {}) {
  const pageSize = spec.pageSize || TABLE_PAGE;
  const mount = () => {
    host.innerHTML = dataTable(spec); wireDataTable(host, spec.id);
    if (host.querySelector('[data-sig]')) host.insertAdjacentHTML('beforeend', sigLegend(legend));
    if (line) host.insertAdjacentHTML('beforeend', `<p class="meta presentation-answer-line"${status ? ' role="status"' : ''}>${esc(line)}</p>`);
    if (method) host.insertAdjacentHTML('beforeend', methodLine(method));
  };
  mount();
  fitSlidePages(host, { id: spec.id, spec, mount, pageSize });
}

const groupName = (plan, x) => (x.label || levelLabel(plan, x.level));

function levelsTable(id, title, a, plan, by) {
  const all = { level: null, label: by ? 'All' : 'Pooled', k_trials: a.k_trials, k_outcomes: a.k_outcomes, pool: a.pool, detectable: a.detectable };
  const items = [all, ...a.levels, ...a.left], mt = plan.minTrials ?? 3;
  const est = x => (x.pool.est == null ? `Not pooled: ${x.k_trials} ${x.k_trials === 1 ? 'trial' : 'trials'}, ${mt} needed` : ci(x.pool.est, x.pool.ci_lo, x.pool.ci_hi));
  const columns = [
    { key: 'level', label: by ? 'Group' : 'Rows', hideable: false, cell: x => esc(groupName(plan, x)), sort: x => groupName(plan, x) },
    { key: 'est', label: 'Sham SMCR (95% CI)', sort: x => x.pool.est, cell: x => (x.pool.est == null ? `<span class="meta">${esc(est(x))}</span>` : `<strong>${esc(est(x))}</strong>`), text: est },
    { key: 'p', label: 'p vs no change', sort: x => x.pool.p, cell: x => esc(pT(x.pool.p)), sig: x => (x.level == null ? sigOf(x.pool.p) : sigOf(x.pool.p, x.p_holm)) },
    ...(a.levels.length > 1 ? [{ key: 'p_holm', label: 'p, Holm', sort: x => x.p_holm, cell: x => esc(pT(x.p_holm)) }] : []),
    { key: 'trials', label: 'Trials', sort: x => x.k_trials, cell: x => String(x.k_trials) },
    { key: 'outcomes', label: 'Outcomes', sort: x => x.k_outcomes, cell: x => String(x.k_outcomes) },
    { key: 'detectable', label: 'Detectable difference', title: 'The difference a two-sided 5% test would detect with 80% power', sort: x => x.detectable, cell: x => esc(f2(x.detectable)) },
  ];
  return ({ id, label: title, file: title, cls: 'ep-table presentation-data-table', columns, search: false, noun: 'groups', rows: items.map(x => ({ data: x, pinned: x.level == null })) });
}

/** A level's printed name: a number's band with its unit (the answer's own label), else the plan's label. */
const namer = (a, plan) => { const own = new Map([...a.levels, ...a.left].filter(x => x.label).map(x => [String(x.level), x.label])); return l => own.get(String(l)) || levelLabel(plan, l); };

function pairsTable(id, title, a, plan) {
  const L = namer(a, plan);
  return ({ id, label: title, file: title, cls: 'ep-table presentation-data-table', search: false, noun: 'differences', columns: [
    { key: 'pair', label: 'Difference', hideable: false, cell: c => esc(`${L(c.a)} − ${L(c.b)}`), sort: c => `${L(c.a)} ${L(c.b)}` },
    { key: 'est', label: 'Difference in sham SMCR (95% CI)', sort: c => c.est, cell: c => `<strong>${esc(ci(c.est, c.lo, c.hi))}</strong>`, text: c => ci(c.est, c.lo, c.hi) },
    { key: 'p', label: 'p', sort: c => c.p, cell: c => esc(pT(c.p)) },
    { key: 'p_adj', label: 'p, Holm', sort: c => c.p_adj, cell: c => esc(pT(c.p_adj)), sig: c => sigOf(c.p, c.p_adj) },
    { key: 'detectable', label: 'Detectable difference', sort: c => c.detectable, cell: c => esc(f2(c.detectable)) }],
    rows: a.pairs.map(c => ({ data: c })) });
}

/** Row minus column below the diagonal, the Holm p of the pair above it, as the Explore page's matrix. */
export function matrixHtml(title, a, plan) {
  const L = namer(a, plan), k = new Map(a.levels.map(l => [l.level, l.k_trials]));
  const levels = [...new Set(a.pairs.flatMap(c => [c.a, c.b]))].sort((x, y) => L(x).localeCompare(L(y)));
  const of = (x, y) => { const c = a.pairs.find(p => p.a === x && p.b === y); if (c) return { ...c, sign: 1 }; const d = a.pairs.find(p => p.a === y && p.b === x); return d ? { ...d, sign: -1 } : null; };
  const name = x => `${L(x)}${k.has(x) ? ` (${k.get(x)})` : ''}`, max = Math.max(...a.pairs.map(c => Math.abs(c.est ?? 0)), 1e-9);
  const cell = (x, y, i, j) => {
    if (i === j) return '<td class="ui-matrix-self"></td>';
    const c = of(x, y); if (!c || c.est == null) return '<td></td>';
    const sig = sigOf(c.p, c.p_adj) === 'strong' ? 'strong' : null;   // marked by Holm's p alone, as Explore's matrix is
    // the value and its bracket break apart, never inside either, so a cell of a narrow column wraps rather than runs into the next
    if (i < j) return `<td>${esc(pT(c.p_adj))} <span class="presentation-matrix-part">(${esc(pT(c.p))})</span></td>`;
    const est = c.sign * c.est, lo = c.sign === 1 ? c.lo : -c.hi, hi = c.sign === 1 ? c.hi : -c.lo;
    // filled as Explore's matrix is (lib/explore-view.mjs pairsHtml): blue where the row is higher, red where lower, deeper when larger
    // the mark sits on the difference it qualifies (a co-author, 30 Nov 2026: stars on the significant values)
    return `<td data-dir="${est >= 0 ? 'up' : 'down'}" style="--size:${(Math.abs(est) / max).toFixed(3)}"${sig ? ` data-sig="${sig}"` : ''}>${esc(f2(est))} <span class="presentation-matrix-part">(${esc(f2(lo))} to ${esc(f2(hi))})${sig ? sigMark(sig) : ''}</span></td>`;
  };
  return tableRegion({ label: title, html: `<table class="ep-table ui-matrix presentation-matrix"><thead><tr><th scope="col">Row minus column (below); Holm p (above)</th>${levels.map(y => `<th scope="col">${esc(name(y))}</th>`).join('')}</tr></thead>
    <tbody>${levels.map((x, i) => `<tr><th scope="row">${esc(name(x))}</th>${levels.map((y, j) => cell(x, y, i, j)).join('')}</tr>`).join('')}</tbody></table>` })
    + matrixKey({ max, marks: { strong: a.pairs.some(c => sigOf(c.p, c.p_adj) === 'strong') }, nominal: false });
}

/**
 * A matrix is one object: it is not paged but drawn smaller until all of it shows on the slide (no row below the bottom; 29 Nov 2026: slide 27's eighth row was under the fold at 1280x720), never under 11 px text, as deck-render reads.
 */
function fitMatrix(host) {
  const table = host.querySelector('.presentation-matrix');
  if (!table || !host.closest('.presentation-document')) return;
  const fit = () => {
    if (!host.isConnected) return;
    table.style.zoom = '';
    const box = table.closest('.ui-table-region') || table.parentElement, base = parseFloat(getComputedStyle(table).zoom) || 1;
    const font = parseFloat(getComputedStyle(table.querySelector('td, th') || table).fontSize) || 13, least = Math.min(1, 11 / (font * base));
    let k = 1;
    for (let tries = 0; tries < 5 && box.clientHeight; tries++) {
      // its height only: its cells wrap to the slide's width (presentation.css .presentation-matrix)
      const over = Math.max(box.scrollHeight - box.clientHeight, slideExcess(host));
      if (over <= 1) break;
      const h = table.getBoundingClientRect().height || 1;
      k = Math.max(least, k * ((h - over) / h) * 0.99);
      table.style.zoom = String(base * k);
      if (k === least) break;
    }
  };
  fit();
  watchWidth(host, fit);
  watchSlideHeight(host, fit);
}

/** The outcomes the question keeps, one row each: trial (opening its data), outcome, group, sham SMCR with its CI and SE, and `fields`. */
function trialsTable(id, title, rows, q, plan, by) {
  const kept = rows.filter(r => !(q.without || []).includes(r.trial) && Object.entries(q.only || {}).every(([k, v]) => !v?.length || v.includes(levelOf(r, k))));
  const lo = r => r.yi - 1.959964 * Math.sqrt(r.vi), hi = r => r.yi + 1.959964 * Math.sqrt(r.vi), val = (r, k) => (typeof r[k] === 'number' ? String(r[k]) : levelOf(r, k) == null ? '' : levelLabel(plan, levelOf(r, k)));
  const extra = (q.fields || []).filter(k => kept.some(r => r[k] != null)).map(k => ({ key: `f-${k}`, label: columnLabel(k, plan), cell: r => esc(val(r, k)), text: r => val(r, k), sort: r => (typeof r[k] === 'number' ? r[k] : val(r, k)) }));
  return ({ id, label: title, file: title, cls: 'ep-table presentation-data-table', noun: 'outcomes', columns: [
    { key: 'trial', label: 'Trial', hideable: false, cell: r => (r.paper_id ? uiLink({ label: r.trial, title: 'Open its data', attrs: { 'data-open-study': r.paper_id } }) : esc(r.trial)), text: r => r.trial, sort: r => r.trial },
    ...(by ? [{ key: 'group', label: columnLabel(by, plan), cell: r => esc(val(r, by)), text: r => val(r, by), sort: r => val(r, by) }] : []),
    { key: 'outcome', label: 'Outcome', cell: r => esc([r.outcome_slot, r.instrument].filter(Boolean).join(' ')), sort: r => `${r.trial} ${r.outcome_slot}` },
    { key: 'est', label: 'Sham SMCR (95% CI)', sort: r => r.yi, cell: r => esc(ci(r.yi, lo(r), hi(r))), text: r => ci(r.yi, lo(r), hi(r)) },
    { key: 'se', label: 'SE', sort: r => Math.sqrt(r.vi), cell: r => esc(f2(Math.sqrt(r.vi))) }, ...extra],
    rows: kept.map(r => ({ data: r })), onStudy: openStudy });
}

const est = (p, mt) => (p?.est == null ? `Not pooled: ${p?.k_trials ?? 0} trials, ${mt} needed` : ci(p.est, p.ci_lo, p.ci_hi));
const f3 = x => (x == null || !Number.isFinite(x) ? '' : x.toFixed(3).replace('-', '−'));
const trialCell = t => (t.paperId ? uiLink({ label: t.trial, title: 'Open its data', attrs: { 'data-open-study': t.paperId } }) : esc(t.trial));
const flagOf = t => [t.outlier ? 'Outlying' : '', t.influential ? 'influential' : ''].filter(Boolean).join(', ').replace(/^i/, 'I');

/** Each trial left out, most influential first: its Cook's distance, DFBETAS, studentized residual and the pool without it. */
function looTable(id, title, a, plan) {
  const mt = plan.minTrials ?? 3, J = a.k_trials, list = [...a.trials].sort((x, y) => (y.cook ?? -1) - (x.cook ?? -1) || x.trial.localeCompare(y.trial));
  return ({ id, label: title, file: title, cls: 'ep-table presentation-data-table', noun: 'trials', columns: [
    { key: 'trial', label: 'Trial left out', hideable: false, cell: trialCell, text: t => t.trial, sort: t => t.trial },
    { key: 'outcomes', label: 'Outcomes', sort: t => t.k_outcomes, cell: t => String(t.k_outcomes) },
    { key: 'cook', label: 'Cook\'s distance', title: `Influential above 4 / ${J} = ${f3(4 / J)}`, sort: t => t.cook, cell: t => esc(f3(t.cook)) },
    { key: 'dfbetas', label: 'DFBETAS', sort: t => t.dfbetas, cell: t => esc(f3(t.dfbetas)) },
    { key: 'x2', label: 'Residual χ² (df)', title: 'The studentized residual of the trial\'s outcomes against the fit without it', sort: t => t.X2, cell: t => esc(t.X2 == null ? '' : `${f2(t.X2)} (${t.df})`), text: t => (t.X2 == null ? '' : `${f2(t.X2)} (${t.df})`) },
    { key: 'p_bonf', label: `p, Bonferroni over ${J}`, sort: t => t.p_bonf, cell: t => esc(pT(t.p_bonf)), sig: t => sigOf(t.p_bonf) },
    { key: 'flag', label: 'Flag', sort: t => flagOf(t), cell: t => (flagOf(t) ? `<strong>${esc(flagOf(t))}</strong>` : ''), text: flagOf },
    { key: 'est', label: 'Sham SMCR without it (95% CI)', sort: t => t.pool.est, cell: t => esc(est(t.pool, mt)), text: t => est(t.pool, mt) },
    { key: 'delta', label: 'Change from all', title: 'The pool without the trial minus the pool of all', sort: t => t.delta, cell: t => esc(f2(t.delta)) }],
    rows: list.map(t => ({ data: t })), onStudy: openStudy });
}
/** The lines under the influence table: the pool of all, and the pools without the flagged trials. */
export function looLine(a, plan) {
  const mt = plan.minTrials ?? 3, i = a.influence, one = (label, p) => (p ? `${label} (${p.k_trials} trials): ${est(p, mt)}, p ${pT(p.p)}` : '');
  const parts = [`All ${a.k_trials} trials: ${est(a.pool, mt)}`, `leaving out any one trial, ${f2(a.range?.[0])} to ${f2(a.range?.[1])}`];
  if (i) parts.push(one('without the outlying', i.pools.outliers), one('without the influential', i.pools.influential), one('without either', i.pools.either));
  return `${parts.filter(Boolean).join('; ')}. Outlying: Bonferroni p below 0.05; influential: Cook's distance above 4 / ${a.k_trials}.${a.posthoc ? ' Post hoc, exploratory.' : ''}`;
}
/** The pool as trials are added by publication year, one row a trial added. */
function cumulativeTable(id, title, a, plan) {
  const mt = plan.minTrials ?? 3;
  return ({ id, label: title, file: title, cls: 'ep-table presentation-data-table', noun: 'steps', columns: [
    { key: 'year', label: 'Year', sort: t => t.year, cell: t => String(t.year) },
    { key: 'trial', label: 'Trial added', hideable: false, cell: trialCell, text: t => t.trial, sort: t => t.trial },
    { key: 'trials', label: 'Trials', sort: t => t.k_trials, cell: t => String(t.k_trials) },
    { key: 'outcomes', label: 'Outcomes', sort: t => t.k_outcomes, cell: t => String(t.k_outcomes) },
    { key: 'est', label: 'Sham SMCR so far (95% CI)', sort: t => t.pool.est, cell: t => `<strong>${esc(est(t.pool, mt))}</strong>`, text: t => est(t.pool, mt) },
    { key: 'pi', label: '95% PI', sort: t => t.pool.pi_lo, cell: t => esc(t.pool.pi_lo == null ? '' : `${f2(t.pool.pi_lo)} to ${f2(t.pool.pi_hi)}`) },
    { key: 'p', label: 'p vs no change', sort: t => t.pool.p, cell: t => esc(pT(t.pool.p)), sig: t => sigOf(t.pool.p) }],
    rows: a.steps.map(t => ({ data: t })), onStudy: openStudy });
}
export function cumulativeLine(a) {
  const first = a.steps.find(t => t.pool.ci_lo > 0 && a.steps.slice(a.steps.indexOf(t)).every(u => u.pool.ci_lo > 0));
  const parts = [a.first.length ? `The first ${a.first.length} trials (${a.first.join(', ')}) enter with the next` : '',
    first ? `the CI is above 0 from ${first.year} (${first.k_trials} trials) on` : 'the CI does not stay above 0',
    a.no_year.length ? `no year: ${a.no_year.join(', ')}` : ''];
  return `${parts.filter(Boolean).join('; ')}. Post hoc, exploratory.`.replace(/^./, c => c.toUpperCase());
}

const openStudy = id => document.dispatchEvent(new CustomEvent('lykos:open-study', { detail: { id } }));

function drawForestInto(box, f, a) {
  const style = figureTokens(null, { medium: 'screen', chart: 'forest' });
  const pts = [...f.rows, ...(f.foot ? [f.foot] : [])].map(r => ({ est: r.value, lo: r.lo, hi: r.hi }));
  const [lo, hi] = sharedAxis(pts), units = f.rows.length;
  const media = box.querySelector('[data-explore-forest]'), foot = box.querySelector('[data-explore-forest-pages]');
  // the column head names the measure once: "Cumulative sham SMCR (95% CI)", not the axis label's own parenthesis and the head's again
  const measure = f.measure || String(f.xLabel || '').replace(/\s*\([^)]*\)$/, '');
  // rows a page: FOREST_PAGE, or on a slide the rows its height shows (as a slide's tables, views/presentation-content.mjs fitSlidePages)
  let page = 1, per = FOREST_PAGE;
  const draw = () => {
    const last = Math.max(1, Math.ceil(units / per));
    page = Math.min(page, last);
    const width = Math.max(320, Math.round(media.getBoundingClientRect().width || 0) || 720);
    media.innerHTML = sanitizeSvg(forestSvg(f.rows.map((r, i) => ({ ...r, row: i })), { style, width, xLabel: f.xLabel, measure, limits: { lo, hi }, offset: (page - 1) * per, page: per, foot: f.foot,
      decimals: a.set === 'responders' ? 1 : 2, note: last > 1 ? `Rows ${(page - 1) * per + 1}–${Math.min(units, page * per)} of ${units}${f.foot ? '; the overall pool is on every page' : ''}` : '' }));
    // a row's mark opens its study's data, as every change forest's does
    media.querySelectorAll('[data-row]').forEach(mk => { const id = f.rows[Number(mk.getAttribute('data-row'))]?.paperId; if (!id) return; mk.classList.add('syn-study-link'); mk.addEventListener('click', () => openStudy(id)); });
    foot.innerHTML = pager({ id: `${box.id}-pager`, page, pages: last, total: units, label: 'rows', size: per });
    wirePager(foot, `${box.id}-pager`, n => { page = n; draw(); });
  };
  const fit = () => {
    per = FOREST_PAGE; draw();
    for (let tries = 0; tries < 4 && per > 3; tries++) {
      const over = slideExcess(box); if (over <= 1) break;
      // a row's drawn height, from the figure: its rows and about three rows of head, axis and note
      const shownRows = Math.min(per, units - (page - 1) * per) + (f.foot ? 1 : 0), rowPx = (media.getBoundingClientRect().height || 1) / (shownRows + 3);
      per = Math.max(3, per - Math.max(1, Math.ceil(over / rowPx))); page = 1; draw();
    }
    // grown back a row at a time while the whole slide shows (the cut is made in whole rows)
    while (per < Math.min(FOREST_PAGE, units) && slideExcess(box) <= 1) {
      per++; draw();
      if (slideExcess(box) > 1) { per--; draw(); break; }
    }
  };
  fit();
  watchWidth(media, () => { if (media.isConnected) fit(); });
  watchSlideHeight(box, fit);
}

/** Draws the question's answer into `host` (a slide's body): `title` names its table; the test is one line under it. */
export async function mountExploreSource(host, s, key, { title = '' } = {}) {
  const q = exploreQuestion(key);
  if (!q) throw Error('This slide\'s question could not be read.');
  // a question with no show draws its groups; a show this build does not know says so rather than draw another answer
  if (q.show != null && !EXPLORE_SHOWS.includes(q.show)) throw Error(`This slide asks for "${q.show}", which this version of Lykos does not draw.`);
  const show = q.show || 'levels';
  host.innerHTML = '<p class="meta" role="status">Answering</p>';
  if (show === 'power' || show === 'power-forest') return mountPower(host, s, key, q, show, title);
  if (GAP_SHOWS.includes(show)) return mountGap(host, s, key, q, show, title);
  const { a, rows, plan, by } = await askExplore(s, q);
  if (!host.isConnected) return;
  const id = tableId('slide-explore', key).slice(0, 60) + '-' + show;
  const name = title || (by && by !== VS ? columnLabel(by, plan) : 'Explore');
  const line = testLine(a, q, plan), method = showMethod(show, a);
  if (show === 'loo') {
    putTable(host, looTable(id, title || 'Influence of each trial', a, plan), { legend: { adjust: '' }, line: looLine(a, plan), method });
    return { a, plan };
  }
  if (show === 'cumulative' || show === 'cumulative-forest') {
    if (show === 'cumulative') { putTable(host, cumulativeTable(id, title || 'Cumulative by year', a, plan), { legend: { adjust: '' }, line: cumulativeLine(a), method }); return { a, plan }; } else {
      const fr = a.steps.filter(t => t.pool.est != null).map(t => ({ label: `${t.trial}, ${t.k_trials} trials`, value: t.pool.est, lo: t.pool.ci_lo, hi: t.pool.ci_hi, paperId: t.paperId }));
      host.innerHTML = `<div class="presentation-explore-forest" id="${esc(id)}"><div class="chart-svg" data-explore-forest></div><div data-explore-forest-pages></div></div>`;
      // the line first: the forest's rows are fitted to the slide with it in place
      host.insertAdjacentHTML('beforeend', `<p class="meta presentation-answer-line">${esc(cumulativeLine(a))}</p>${methodLine(method)}`);
      drawForestInto(host.firstElementChild, { rows: fr, xLabel: 'Cumulative sham SMCR' }, a);
    }
    return { a, plan };
  }
  if (show === 'forest') {
    const f = exploreForest(rows, a, { only: q.only || {}, without: q.without || [], plan });
    host.innerHTML = `<div class="presentation-explore-forest" id="${esc(id)}"><div class="chart-svg" data-explore-forest></div><div data-explore-forest-pages></div></div>`;
    host.insertAdjacentHTML('beforeend', `${line ? `<p class="meta presentation-answer-line">${esc(line)}</p>` : ''}${methodLine(method)}`);
    drawForestInto(host.firstElementChild, f, a);
    return { a, plan };
  } else if (show === 'trials') { putTable(host, trialsTable(id, name, rows, q, plan, by), { line, method }); return { a, plan }; } else if (show === 'matrix') {
    host.innerHTML = a.pairs.length ? matrixHtml(name, a, plan) : '<p class="meta">No groups to compare</p>';
    host.insertAdjacentHTML('beforeend', `${line ? `<p class="meta presentation-answer-line">${esc(line)}</p>` : ''}${a.pairs.length ? methodLine(method) : ''}`);
    fitMatrix(host);
    return { a, plan };
  } else if (show === 'pairs' && !a.pairs.length) host.innerHTML = '<p class="meta">No groups to compare</p>';
  else { putTable(host, show === 'pairs' ? pairsTable(id, name, a, plan) : levelsTable(id, name, a, plan, by), { line, method }); return { a, plan }; }
  if (line) host.insertAdjacentHTML('beforeend', `<p class="meta presentation-answer-line">${esc(line)}</p>`);
  return { a, plan };
}

async function mountPower(host, s, key, q, show, title) {
  const inputs = await inputsOf(s);
  if (!inputs || !host.isConnected) return null;
  const set = rowSetOf(inputs, q.set || 'primary'), list = moderatorPower(set.rows, set.plan), id = `${tableId('slide-explore', key).slice(0, 60)}-${show}`;
  if (!list.length) { host.innerHTML = '<p class="meta">No moderators to fit</p>'; return { list }; }
  const powerLine = `Detectable: the contrast a two-sided 5% test would find with 80% power on its CR2 df; below 4 df the test is not reliable. ${set.plan ? 'Post hoc, exploratory.' : ''}`.trim();
  if (show === 'power') { putTable(host, powerTable(id, title || 'Power of the meta-regression', list), { legend: { adjust: '' }, line: powerLine, method: gapMethod('power') }); return { list }; }
  else {
    // each contrast on 4 or more CR2 df, against its reference, with its CI; the detectable contrast is the table's
    const rows = list.filter(x => !x.low && x.est != null).map(x => ({ label: `${x.title}: ${x.contrast}`, group: x.title, value: x.est, lo: x.lo, hi: x.hi }));
    host.innerHTML = `<div class="presentation-explore-forest" id="${esc(id)}"><div class="chart-svg" data-explore-forest></div><div data-explore-forest-pages></div></div>`;
    host.insertAdjacentHTML('beforeend', `<p class="meta presentation-answer-line">${esc(powerLine)}</p>${methodLine(gapMethod('power'))}`);
    drawForestInto(host.firstElementChild, { rows, xLabel: 'Contrast in sham SMCR (CR2 95% CI)', measure: 'Contrast in sham SMCR, CR2' }, { set: 'primary' });
  }
  return { list };
}

// ---- the post hoc gap analyses (lib/change-gaps.mjs), answered off the page's thread; an answer is kept for the rows it was made from,
// so a deck drawn again does not refit (the moderators' permutation tests take seconds)
const gapKept = new Map();
const keepGap = (k, v) => { gapKept.delete(k); gapKept.set(k, v); while (gapKept.size > 8) gapKept.delete(gapKept.keys().next().value); return v; };
const digest = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const numberOf = v => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** The primary rows with each moderator term's field made: a column of the extraction table, log2 of the trial's sham-arm n, or a level against the rest. */
export function termRows(rows, terms, valueOf) {
  const nOf = new Map(); for (const r of rows) nOf.set(r.trial, Math.max(nOf.get(r.trial) ?? 0, r.n));
  return rows.map(r => {
    const o = { ...r };
    for (const t of terms) {
      if (t.log2 === 'n') o[t.code] = nOf.get(r.trial) > 0 ? Math.log2(nOf.get(r.trial)) : null;
      else if (t.column) o[t.code] = t.when && !(t.when.in || []).includes(valueOf(r.paper_id, t.when.column)) ? null : numberOf(valueOf(r.paper_id, t.column));
      else if (t.versus) o[t.code] = r[t.versus.field] == null ? null : r[t.versus.field] === t.versus.level ? t.versus.level : (t.versus.other || 'Other');
      else o[t.code] = r[t.var] ?? null;
    }
    return o;
  });
}

/**
 * What a gap question asks of lib/change-gaps.mjs gapAnswer: { prim, other, opts } from the change inputs, the moderators' term columns read
 * through `valueOf(paper, column)`. The summary page's export answers these questions with it in Node (lib/results-deck.mjs), so the page
 * runs no permutation test on its one thread.
 */
export function gapQuestion(inputs, q, show, valueOf) {
  const set = rowSetOf(inputs, 'primary'), plan = set?.plan;
  if (!set?.rows?.length) throw Error('The primary analysis has no rows.');
  const opts = { minTrials: plan.minTrials ?? 3, plan, subsets: q.subsets, fields: q.fields, flagged: q.flagged };
  let prim = set.rows;
  if (show === 'moderators') {
    const terms = (q.terms || []).map(t => ({ code: t.code, var: t.code, title: t.title, unit: t.unit, per: t.per, ref: t.ref ?? t.versus?.other, level: 'trial' }));
    prim = termRows(set.rows, q.terms || [], valueOf); opts.terms = terms;
  }
  const other = show === 'sensitivity' ? { resp: rowSetOf(inputs, 'responders')?.rows || [] } : show === 'sham-active' ? { act: rowSetOf(inputs, 'active')?.rows || [] } : {};
  return { prim, other, opts };
}

async function mountGap(host, s, key, q, show, title) {
  const inputs = await inputsOf(s);
  if (!inputs) throw Error('This project has no change syntheses to ask.');
  const id = `${tableId('slide-explore', key).slice(0, 60)}-${show}`;
  // an answer handed with the inputs (the summary page's, made at export) is drawn as it is
  const handed = given?.answers?.[key];
  if (handed) { putTable(host, gapTable(show, id, title, handed, false), { legend: { adjust: '' }, line: gapLine(show, handed, false), method: gapMethod(show, { perms: (handed.rows || []).find(r => r.permutations)?.permutations ?? null }) }); return { rows: handed.rows }; }
  const plan = rowSetOf(inputs, 'primary')?.plan;
  const { prim, other, opts } = gapQuestion(inputs, q, show, show === 'moderators' ? valueReader(s, plan) : null);
  const draw = (ans, pending) => {
    if (!host.isConnected) return;
    putTable(host, gapTable(show, id, title, ans, pending), { legend: { adjust: '' }, line: gapLine(show, ans, pending), status: pending, method: gapMethod(show, { perms: pending ? null : (ans.rows || []).find(r => r.permutations)?.permutations ?? null }) });
  };
  // the answer is kept as its promise, so a slide drawn twice at once (its thumbnail and the slide) asks once
  // the rows' key, and for moderators the term columns read from the extraction table beside the rows (a changed age moves the answer)
  const termsOf = show === 'moderators' ? `|${digest(prim.map(r => (q.terms || []).map(t => r[t.code] ?? '').join(',')).join(';'))}` : '';
  const k = `${inputs.key}|${key}${termsOf}`, ask = o => gapsSoon(show, prim, other, o);
  let kept = gapKept.get(k);
  if (!kept) {
    // the coefficients first (tens of milliseconds), then the permutation p of each test (seconds), drawn again when it comes; asked in
    // that order, since the worker answers one question at a time
    const quick = show === 'moderators' && q.perm ? ask({ ...opts, perm: false }) : null;
    kept = keepGap(k, ask({ ...opts, perm: show === 'moderators' && !!q.perm }));
    kept.catch(() => gapKept.delete(k));
    if (quick) {
      // the slide is shown with the coefficients: the deck waits for this function before it shows a slide, and the permutations take
      // 12 s on Sham (29 Nov 2026: "Preparing slide 45 of 47" for 12 s, the coefficients drawn on the hidden page)
      const first = await quick;
      draw(first, true);
      kept.then(ans => draw(ans, false), () => { const line = host.querySelector('.presentation-answer-line[role="status"]'); if (line) line.textContent = 'The permutation tests could not be run.'; });
      return { rows: first.rows, pending: kept };
    }
  }
  const ans = await kept;
  draw(ans, false);
  return { rows: ans.rows };
}

function gapTable(show, id, title, ans, pending) {
  const name = title || 'Post hoc analyses';
  return show === 'sensitivity' ? sensitivityTable(id, name, ans.rows) : show === 'moderators' ? moderatorsTable(id, name, ans.rows, pending)
    : show === 'sham-active' ? shamActiveTable(id, name, ans.rows) : certaintyTable(id, name, ans.rows);
}

const kText = x => [x.k_trials, x.k_outcomes, x.participants].filter(v => v != null).join('/');
const pctCi = (e, lo, hi) => `${e.toFixed(1)} (${lo.toFixed(1)} to ${hi.toFixed(1)})`;
const gapEst = x => (x.code === 'H6-LOO' ? `${x.lo.toFixed(1)} (without ${x.range.lo}) to ${x.hi.toFixed(1)} (without ${x.range.hi})` : x.est == null ? '' : x.scale === 'percent' ? pctCi(x.est, x.lo, x.hi) : ci(x.est, x.lo, x.hi));
const piText = x => (x.pi_lo == null ? '' : x.scale === 'percent' ? `${x.pi_lo.toFixed(1)} to ${x.pi_hi.toFixed(1)}` : `${f2(x.pi_lo)} to ${f2(x.pi_hi)}`);
const table = (id, title, noun, columns, list) => ({ id, label: title, file: title, cls: 'ep-table presentation-data-table', noun, search: false, columns, rows: list.map(x => ({ data: x })) });

function sensitivityTable(id, title, list) {
  return table(id, title, 'analyses', [
    // the model and the note under the analysis, so the slide's table fits its width (a Note column ran it to 1,906 px at 1440)
    { key: 'analysis', label: 'Analysis', hideable: false, cell: x => `${esc(x.analysis)}<br><span class="meta">${esc([x.model, x.note].filter(Boolean).join('; '))}</span>`,
      text: x => [x.analysis, x.model, x.note].filter(Boolean).join('; '), sort: x => x.analysis },
    { key: 'k', label: 'Trials/outcomes/participants', cell: x => esc(x.code === 'H6-LOO' ? `${x.k_trials} each` : kText(x)), sort: x => x.k_trials },
    { key: 'est', label: 'Estimate (95% CI)', cell: x => `<strong>${esc(gapEst(x))}</strong>`, text: gapEst, sort: x => x.est },
    { key: 'pi', label: '95% PI', cell: x => esc(piText(x)), text: piText, sort: x => x.pi_lo },
    { key: 'p', label: 'p', cell: x => esc(pT(x.p)), sig: x => sigOf(x.p), sort: x => x.p }], list);
}
function moderatorsTable(id, title, list, pending) {
  const F = x => (x.F == null ? '' : `${f2(x.F)} (${x.df1}, ${f2(x.df2)})`), perm = x => (x.perm_p == null ? '' : `${pT(x.perm_p)} (${x.perm_n_ge}/${x.perm_n})`);
  return table(id, title, 'coefficients', [
    { key: 'title', label: 'Moderator', hideable: false, cell: x => esc(x.title), sort: x => x.title },
    { key: 'term', label: 'Coefficient', cell: x => esc(x.term), sort: x => x.term },
    { key: 'k', label: 'Trials/outcomes', cell: x => esc(kText(x)), sort: x => x.k_trials },
    { key: 'est', label: 'Coefficient (CR2 95% CI)', cell: x => `<strong>${esc(ci(x.est, x.lo, x.hi))}</strong>`, text: x => ci(x.est, x.lo, x.hi), sort: x => x.est },
    { key: 'p', label: 'p, CR2', cell: x => esc(pT(x.p)), sig: x => sigOf(x.p), sort: x => x.p },
    { key: 'F', label: 'F (df), CR2 HTZ', cell: x => esc(F(x)), text: F, sort: x => x.F },
    { key: 'p_test', label: 'p, CR2 HTZ', cell: x => esc(pT(x.p_test)), sort: x => x.p_test },
    ...(pending || list.some(x => x.perm_p != null) ? [{ key: 'perm', label: 'p, permutation', cell: x => (pending ? '<span class="meta">Running</span>' : esc(perm(x))), text: perm, sort: x => x.perm_p }] : [])], list);
}
function shamActiveTable(id, title, list) {
  const e = x => (x.r != null ? `r = ${f2(x.r)}` : ci(x.est, x.lo, x.hi));
  return table(id, title, 'analyses', [
    { key: 'subset', label: 'Trials', hideable: false, cell: x => esc(x.subset), sort: x => x.subset },
    { key: 'analysis', label: 'Analysis', cell: x => esc(x.analysis), sort: x => x.analysis },
    { key: 'k', label: 'Trials with both arms', cell: x => String(x.k), sort: x => x.k },
    { key: 'est', label: 'Estimate (95% CI)', cell: x => `<strong>${esc(e(x))}</strong>`, text: e, sort: x => x.r ?? x.est },
    { key: 'p', label: 'p', cell: x => esc(pT(x.p)), sig: x => sigOf(x.p), sort: x => x.p }], list);
}
function certaintyTable(id, title, list) {
  const pc = x => `${Math.round(100 * x.share_high)}%`, sse = x => (x.egger_p == null ? x.small_study : `${x.small_study} (Egger CR2 p ${pT(x.egger_p)})`);
  const pi = x => `${f2(x.pi_lo)} to ${f2(x.pi_hi)}`;
  return table(id, title, 'estimates', [
    { key: 'label', label: 'Estimate', hideable: false, cell: x => esc(x.label), sort: x => x.label },
    { key: 'k', label: 'Trials/outcomes/participants', cell: x => esc(kText(x)), sort: x => x.k_trials },
    { key: 'est', label: 'Sham SMCR (95% CI)', cell: x => esc(ci(x.est, x.lo, x.hi)), text: x => ci(x.est, x.lo, x.hi), sort: x => x.est },
    { key: 'pi', label: '95% PI', cell: x => esc(pi(x)), text: pi, sort: x => x.pi_lo },
    { key: 'high', label: 'Participants in high-risk trials', cell: x => esc(pc(x)), text: pc, sort: x => x.share_high },
    { key: 'rob', label: 'Risk of bias', cell: x => esc(x.risk_of_bias), sort: x => x.risk_of_bias },
    { key: 'inc', label: 'Inconsistency', cell: x => esc(x.inconsistency), sort: x => x.inconsistency },
    { key: 'imp', label: 'Imprecision', cell: x => esc(x.imprecision), sort: x => x.imprecision },
    { key: 'ss', label: 'Small-study effects', cell: x => esc(sse(x)), text: sse, sort: x => x.egger_p },
    { key: 'cert', label: 'Certainty', cell: x => `<strong>${esc(x.certainty)}</strong>`, text: x => x.certainty, sort: x => x.downgrades }], list);
}
/** The line under a gap table: what it rests on, in one plain line. */
export function gapLine(show, ans, pending = false) {
  const fl = ans.flagged, fz = fl && (fl.outliers.length || fl.influential.length) ? ` Flagged: outlying ${fl.outliers.join(', ') || 'none'}; influential ${fl.influential.join(', ') || 'none'}.` : '';
  if (show === 'sensitivity') return 'Outlying: studentized residual with Bonferroni p below 0.05; influential: Cook\'s distance above 4 / trials. Responders in percent. Post hoc, exploratory.';
  if (show === 'moderators') return pending ? 'Running the permutation tests (999 draws each).' : 'Univariable, outcomes in trials; the permutation p permutes the moderator across trials. Post hoc, exploratory.';
  if (show === 'sham-active') return `One effect per trial for each arm (rho 0.5), over the outcomes with both arms.${fz} Post hoc, exploratory.`;
  if (show === 'certainty') return `The registered GRADE rule applied to each level with 3 or more trials; mechanical, not a person's judgement.${fz} Post hoc, exploratory.`;
  return '';
}
