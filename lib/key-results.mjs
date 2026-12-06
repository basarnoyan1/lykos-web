// Key results (docs/Key_Results.md): the significant results of a project that it can stand behind, read from the analyses it holds, for the
// one slide its owner shows when asked "what did you find?" (the owner, 4 Dec 2026). Nothing is stored: like lib/results.mjs, this is a view
// of the record, computed when asked, so the slide is current whenever the analyses are. Nothing is recomputed either: every estimate,
// interval and p value is the one the analysis saved; the only arithmetic is the multiplicity of each family, by lib/report-ledger.mjs, the
// rule the Lykos Reports' analysis book grades with, so the slide and the book agree on what is significant.
//
// A significant result is confident when all of these hold, and held back, with its reasons, when any fails:
//   - its analysis ran on the data as they are now (the input status every result carries: lib/results.mjs);
//   - it survives the adjustment of its family (the analysis's own, such as Holm–Šidák over a survival analysis's pairs, and Holm over the
//     family's tests, as the analysis book does);
//   - none of the ledger's red flags (fewer than 3 studies, a model-based test only, below 4 CR2 df);
//   - none of the warnings the app already gives the analysis's own page (a Cox model's events per variable below 10 or proportional
//     hazards rejected: views/analysis-survival.mjs), carried as the ledger's `cap`.
// Whether an analysis was registered is not judged here: the record rarely says (a case-series review had no plan or registration on
// record), so every row is treated as the authors' own headline and the book's amber reasons (post hoc, supporting) do not hold a row back.
//
// Each finding is one contrast: a survival analysis's pair is one row, its Cox hazard ratio shown on the row of the same pair rather than
// as a second finding. Read: the pooled meta-analyses and the time-to-event analysis. Not yet (work queue row 87): saved and advanced
// dataset analyses (a model's intercept and adjustment covariates are not findings, and nothing on record says which terms are),
// SWiM sign tests, the change synthesis and the Syntheses table.
import { lib_outcomes$PRIMARY as PRIMARY, lib_outcomes$outcomes as outcomes, lib_outcomes$analysisOf as analysisOf, lib_outcomes$timepointsOf as timepointsOf, lib_outcomes$slotId as slotId } from "../boot.mjs";
import { pooledInputStatus } from './analysis-inputs.mjs';
import { survivalInputStatus } from './survival-run.mjs';
import { isStale } from './dataset-analysis-core.mjs';
import { updatesItself } from './auto-rerun-state.mjs';
import { certainty } from './grade.mjs';
import { gradeLedger, fmtP } from './report-ledger.mjs';
import { lib_effect_measures$MEASURES as MEASURES } from "../boot.mjs";
import { lib_cells$columnsOf as columnsOf } from "../boot.mjs";

const ALPHA = 0.05;
const RATIO = new Set(['RR', 'OR', 'HR', 'IRR', 'ROM']);
// a single group's pooled proportion or mean has no null to test: it is an estimate, shown as one, never counted as significant
const SINGLE = new Set(MEASURES.filter(m => ['proportion', 'single-mean'].includes(m.family)).map(m => m.id));
const PROPORTION = new Set(MEASURES.filter(m => m.family === 'proportion').map(m => m.id));
const fin = v => v != null && v !== '' && Number.isFinite(Number(v));
const arr = v => (Array.isArray(v) ? v : v == null ? [] : [v]);
/** A number as a slide writes it: two decimals, trailing zeros dropped; three significant figures above 100. */
export const fmtNum = (v, d = 2) => (!fin(v) ? '' : Math.abs(v) >= 100 ? String(Number(Number(v).toPrecision(3))) : Number(v).toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''));
/** An estimate or a bound: two decimals kept, so an interval's ends read alike; three significant figures from 100. */
const fixed = v => (Math.abs(v) >= 100 ? String(Number(Number(v).toPrecision(3))) : Number(v).toFixed(2));
/** "p 0.004", "p <0.001": the p as the analysis book prints it. */
export const pText = p => (fin(p) ? `p ${fmtP(Number(p))}` : '');
const day = at => (at ? String(at).slice(0, 10) : '');

// Why a current, significant result is not on the slide, in the words the slide prints.
// a changed result the window runs again by itself (lib/auto-rerun.mjs): it waits for that, not for a press of Run
export const UPDATING = 'Updating with the changed data';
const STALE = { stale: 'The data changed after the analysis ran; re-run it', untracked: 'The analysis keeps no record of its inputs; re-run it so the data can be checked against it' };

/** The survival analysis's findings: the overall test, then one row per pair (or the one contrast of two groups), with the Cox ratio of the same pair. */
function survivalFindings(s) {
  const sv = s.survival, e = sv?.ext;
  if (!sv || !e?.tests) return [];
  const status = survivalInputStatus(s), at = sv.at || e.at || null, out = [];
  // the event the run counted: the column its settings name, else the one with the event role
  const cols = columnsOf(s, 'patients'), evId = (e.inputSpec || e.spec || {}).event;
  const event = (evId && cols.find(c => c.id === evId)?.name) || cols.find(c => c.role === 'event')?.name || 'Event';
  const fewer = /^(?:event|events|status|outcome)$/i.test(event) ? 'Fewer events' : `Less ${event.toLowerCase()}`;
  const by = e.groupName || 'group';
  const lr = e.tests.logrank, groups = arr(lr?.groups || e.tests.groups || e.groups);
  const nOf = g => { const i = groups.indexOf(g); return i < 0 ? null : { n: arr(lr?.n)[i], events: arr(lr?.observed)[i], expected: arr(lr?.expected)[i] }; };
  const tally = g => { const x = nOf(g); return x && fin(x.n) && fin(x.events) ? `${g} ${fmtNum(x.events, 0)} of ${fmtNum(x.n, 0)}` : g; };
  // the Cox model's ratio of a group against its reference, and what the analysis page says limits it
  const cox = e.cox || sv.cox || null, ref = cox?.reference || e.reference || '';
  const coxCaveats = [];
  if (cox) {
    if (fin(cox.epv) && cox.epv < 10) coxCaveats.push(`${fmtNum(cox.epv, 1)} events per variable: treat as exploratory`);
    const ph = cox.phGlobalP ?? cox.phP;
    if (fin(ph) && ph < 0.05) coxCaveats.push(`proportional hazards rejected (${pText(ph)})`);
  }
  const hrOf = (a, b) => {
    if (!cox || !ref || (a !== ref && b !== ref)) return null;
    // the run's own Cox (ext.cox: one object per term) or the legacy one the rest of the app reads (parallel arrays)
    const term = a === ref ? b : a, terms = arr(cox.terms), i = terms.findIndex(t => (typeof t === 'object' ? t?.term : t) === term);
    if (i < 0) return null;
    const t = typeof terms[i] === 'object' ? terms[i] : { hr: arr(cox.hr)[i], lo: arr(cox.lower)[i], hi: arr(cox.upper)[i], p: arr(cox.p)[i] };
    if (!fin(t.hr)) return null;
    return { label: 'HR', of: `${term} vs ${ref}`, est: Number(t.hr), lo: Number(t.lo), hi: Number(t.hi), p: t.p, caveats: coxCaveats };
  };
  const total = { n: sv.n ?? e.population?.used, events: sv.events };
  // which of a pair had fewer events than the log-rank test expected of it: the direction the test's own observed and expected counts give
  // (the overall test's, so with three or more groups it orders the pair by each group's observed over expected, not by a new estimate)
  const better = (a, b) => { const x = nOf(a), y = nOf(b); if (!x || !y || !fin(x.expected) || !fin(y.expected) || !x.expected || !y.expected) return null; const ra = x.events / x.expected, rb = y.events / y.expected; return ra === rb ? null : ra < rb ? [a, b] : [b, a]; };
  if (lr && fin(lr.p) && groups.length > 2) {
    out.push({ id: 'survival.overall', source: 'survival', family: 'Survival: overall', title: `${event} by ${by.toLowerCase()}`,
      statement: `${event} differed across the ${groups.length} ${by.toLowerCase()} groups`, test: `Log-rank test, ${fmtNum(lr.df, 0)} df`,
      p: Number(lr.p), n: total.n, events: total.events, detail: groups.map(tally), detailHead: `With ${event.toLowerCase()}`, at, status });
  }
  const pairs = arr(e.tests.pairwise);
  const pairRows = groups.length === 2 && lr && fin(lr.p) ? [{ a: groups[0], b: groups[1], p: lr.p, padj: null }] : pairs;
  for (const r of pairRows) {
    if (!fin(r.p)) continue;
    const dir = better(r.a, r.b), hr = hrOf(r.a, r.b), x = nOf(r.a), y = nOf(r.b);
    out.push({ id: `survival.${r.a}|${r.b}`, source: 'survival', family: groups.length === 2 ? 'Survival: overall' : 'Survival: pairs',
      title: `${r.a} vs ${r.b}`,
      statement: dir ? `${fewer} with ${dir[0]} than with ${dir[1]}` : `${event} differed between ${r.a} and ${r.b}`,
      test: groups.length === 2 ? 'Log-rank test' : 'Log-rank test, Holm–Šidák adjusted over the pairs',
      p: Number(r.p), pAdj: fin(r.padj) ? Number(r.padj) : null,
      n: x && y && fin(x.n) && fin(y.n) ? x.n + y.n : null, events: x && y && fin(x.events) && fin(y.events) ? x.events + y.events : null,
      effect: hr, detail: [tally(r.a), tally(r.b)], detailHead: `With ${event.toLowerCase()}`, at, status, figure: { source: 'survival', groups: [r.a, r.b] } });
  }
  if (out[0]?.id === 'survival.overall') out[0].figure = { source: 'survival', groups };
  // what a slide draws for these findings: the saved curves and tests as the run left them (the slide redraws nothing else), each
  // group's counts, and every pair's numbers, so a table can show the pairs that did not differ beside those that did
  // the time axis's label as the Analysis page writes it: months from the column the run started its clock at
  const from = (e.spec || e.inputSpec || {}).from?.col, fromCol = from ? cols.find(c => c.id === from) : null;
  const xLabel = fromCol ? `Months from ${fromCol.type === 'date' ? fromCol.name : fromCol.name.replace(/^months?\s+(to|until)\s+/i, '')}` : 'Months';
  out.summary = { status, at, xLabel, km: e.km || null, tests: e.tests, spec: e.spec || e.inputSpec || {}, event, by, reference: ref, n: total.n, events: total.events,
    caveats: coxCaveats, adjusted: groups.length > 2 && pairs.length > 1,
    groups: groups.map(g => ({ name: g, n: nOf(g)?.n ?? null, events: nOf(g)?.events ?? null })),
    pairs: pairRows.filter(r => fin(r.p)).map(r => ({ id: `survival.${r.a}|${r.b}`, a: r.a, b: r.b, p: Number(r.p), pAdj: fin(r.padj) ? Number(r.padj) : null, effect: hrOf(r.a, r.b) })) };
  return out;
}

/** The pooled meta-analyses, one row per outcome and timepoint, with the certainty rated for that outcome where one is linked to it. */
function pooledFindings(s) {
  const out = [];
  for (const o of outcomes(s)) for (const t of timepointsOf(s, o.id)) {
    const slot = slotId(o.id, t.id), a = analysisOf(s, slot);
    if (!a) continue;
    const est = a.estimate ?? a.est, m = a.measure || 'effect';
    if (!fin(est)) continue;
    const several = timepointsOf(s, o.id).length > 1;
    // certainty joins only through the rating's own link to the outcome (its name is free text and never matched)
    const rated = (s.grade || []).find(g => g.analysisOutcome && g.analysisOutcome === o.id), c = rated ? certainty(rated) : null;
    const single = SINGLE.has(m);
    out.push({ id: `pooled.${slot}`, source: 'pooled', family: `Pooled: ${o.id === PRIMARY ? 'primary outcome' : o.name}`, estimate: single,
      percent: PROPORTION.has(m),
      title: `${o.name || 'Primary outcome'}${several ? `, ${t.label || t.id}` : ''}`,
      statement: `${o.name || 'Primary outcome'}${several ? ` at ${t.label || t.id}` : ''}: pooled ${single ? (PROPORTION.has(m) ? 'proportion' : 'mean') : m}`,
      test: `Meta-analysis, ${{ EE: 'common effect', MH: 'Mantel–Haenszel', PETO: 'Peto' }[a.method] || `random effects (${a.method || 'REML'})`}`,
      effect: { label: single ? '' : m, est: Number(est), lo: Number(a.lo), hi: Number(a.hi), null: RATIO.has(m) ? 1 : 0, percent: PROPORTION.has(m) },
      // a stored pooled result keeps its interval, not a p (a.p of the general model is its coefficient count): its CI decides
      p: fin(a.pval) ? Number(a.pval) : null, k: a.studies ?? a.k,
      certainty: c?.rated ? c.final : null, at: a.at || a.ranAt || null, status: pooledInputStatus(s, a, slot) });
  }
  return out;
}

/**
 * The Kaplan–Meier analyses kept on the patient data (s.datasetAnalyses, kind km), each one cohort's own curve (for example a cohort's
 * progression and death after radiosurgery, work queue row 93). Only those on the data as they are now (a kept analysis reruns itself when
 * its columns change, lib/auto-rerun.mjs); every number is the analysis's own result rows (lib/survival-rows.mjs). A curve of one group has no
 * test, so these stand beside the findings as estimates and never join the ledger; a grouped one carries its log-rank p as the analysis gave it.
 */
function cohortAnalyses(s) {
  const out = [];
  for (const a of s.datasetAnalyses || []) {
    const r = a?.result, km = r?.plot?.km || r?.km;
    if (a?.kind !== 'km' || !Array.isArray(km?.by) || !km.by.length || isStale(a, s)) continue;
    const rows = Array.isArray(r.resultRows) ? r.resultRows : [], of = (g, term) => rows.find(x => x.group === g && x.term === term);
    const where = Array.isArray(a.inputs?.where) ? a.inputs.where.filter(w => w?.[1] === '=').map(w => String(w[2])) : [];
    const event = String(r.plot?.title || '').replace(/^Kaplan–Meier:\s*/, '').replace(/\s+by\s+.*$/, '') || 'Event';
    const groups = km.by.map(g => {
      const med = of(g.group, 'Median'), fu = of(g.group, 'Median follow-up');
      return { name: g.group, n: med?.stats?.n ?? g.n ?? null, events: med?.stats?.events ?? g.events ?? null,
        median: med ? { est: med.stats.estimate ?? null, lo: med.stats.lo ?? null, hi: med.stats.hi ?? null } : null,
        at: rows.filter(x => x.group === g.group && /^At /.test(x.term) && fin(x.stats?.estimate)).map(x => ({ time: x.stats.time, est: x.stats.estimate, lo: x.stats.lo, hi: x.stats.hi })),
        followUp: fu && fin(fu.stats?.estimate) ? { est: fu.stats.estimate, q1: fu.stats.q1, q3: fu.stats.q3 } : null };
    });
    const lr = r.logrank;
    out.push({ id: `dataset.${a.id}`, name: a.name || '', event, where, xLabel: r.plot?.xLabel || 'Months', km: { by: km.by }, groups,
      n: r.n?.used ?? null, events: r.events ?? null, p: km.by.length > 1 && fin(lr?.p) ? Number(lr.p) : null, df: lr?.df ?? null, at: a.at || null });
  }
  return out;
}

/**
 * The key results of a project: { findings, confident, held, tests, significant, at } where `confident` are the significant findings it can
 * stand behind and `held` the significant ones it cannot yet, each with its `reasons`. `at` is the newest run date among the confident ones.
 */
export function keyResults(s) {
  const surv = survivalFindings(s), found = [...surv, ...pooledFindings(s)];
  // the ledger: every finding a test of its family, the analysis's own adjustment as p_adj_src, the app's own warnings as a cap
  const ledger = gradeLedger(found.map(f => {
    const cav = f.source === 'survival' ? [] : f.effect?.caveats || [];
    if (f.estimate) return { family: f.family, measure: 'percent', p: null, main: false };
    return { family: f.family, status: 'registered', main: true, p: f.p, p_adj_src: f.pAdj ?? null, est: f.effect?.est, lo: f.effect?.lo, hi: f.effect?.hi,
      null: f.effect?.null ?? 0, k: f.k != null ? `${f.k} trials` : null, ...(cav.length ? { cap: 'red', capWhy: cav.join('; ') } : {}) };
  }), { alpha: ALPHA });
  const findings = found.map((f, i) => {
    const r = ledger.rows[i], reasons = [];
    if (r.significant || r.modelOnly) {
      if (f.status !== 'current') reasons.push(f.source === 'survival' && updatesItself('survival', f.status) ? UPDATING : STALE[f.status] || STALE.stale);
      if (r.grade === 'red') reasons.push(...r.reasons.filter(x => !/post hoc|supporting|after Holm/.test(x)));
      // the ledger files a registered result that fails Holm as supporting (amber); here it is not confident, whatever the registration
      if (r.holm != null && r.holm >= ALPHA && r.familySize > 1) reasons.push(`Not significant after Holm over its ${r.familySize} tests (adjusted ${pText(r.holm)})`);
    }
    return { ...f, significant: !!r.significant, holm: r.holm, familySize: r.familySize, confident: !!r.significant && !reasons.length, reasons };
  });
  const confident = findings.filter(f => f.confident), held = findings.filter(f => f.significant && !f.confident);
  // the pooled estimates of a single group, on the current data; on changed data they wait as a held test does
  for (const f of findings) if (f.estimate && f.status !== 'current') { f.reasons = [STALE[f.status] || STALE.stale]; held.push(f); }
  const estimates = findings.filter(f => f.estimate && f.status === 'current');
  const at = [...confident, ...estimates].map(f => f.at).filter(Boolean).sort().at(-1) || null;
  const tests = findings.filter(f => !f.estimate).length;
  // the survival analysis as a slide draws it, with each pair's own verdict; only on the data as they are now (a curve is a number too)
  const byId = new Map(findings.map(f => [f.id, f]));
  const survival = surv.summary?.status === 'current'
    ? { ...surv.summary, pairs: surv.summary.pairs.map(x => ({ ...x, confident: !!byId.get(x.id)?.confident })) } : null;
  return { findings, confident, estimates, held, tests, significant: findings.filter(f => f.significant).length, at, survival, cohorts: cohortAnalyses(s) };
}

/** The tests whose significance differs between two keyResults of a project (an automatic re-run's before and after): [{ id, title, significant, p, was }]. */
export function significanceShifts(before, after) {
  const was = new Map(before.findings.filter(f => !f.estimate).map(f => [f.id, f]));
  return after.findings.filter(f => !f.estimate && was.has(f.id) && was.get(f.id).significant !== f.significant)
    .map(f => ({ id: f.id, title: f.title, significant: f.significant, p: f.pAdj ?? f.p, was: was.get(f.id).pAdj ?? was.get(f.id).p }));
}
/** "GTR alone vs Incomplete + SRS: no longer significant (p 0.04 to p 0.06)". */
export const shiftText = x => `${x.title}: ${x.significant ? 'now significant' : 'no longer significant'} (${[pText(x.was), pText(x.p)].filter(Boolean).join(' to ')})`;

/** The effect of a finding as one phrase: "HR 11.01 (95% CI 2.60 to 46.56), Incomplete resection alone vs GTR alone". */
export function effectText(e) {
  if (!e || !fin(e.est)) return '';
  if (e.percent) { const pc = v => `${(Number(v) * 100).toFixed(1)}%`; return `${pc(e.est)}${fin(e.lo) && fin(e.hi) ? ` (95% CI ${pc(e.lo)} to ${pc(e.hi)})` : ''}`; }
  const ci = fin(e.lo) && fin(e.hi) ? ` (95% CI ${fixed(e.lo)} to ${fixed(e.hi)})` : '';
  return `${e.label ? `${e.label} ` : ''}${fixed(e.est)}${ci}${e.of ? `, ${e.of}` : ''}`;
}
/** The test line of a finding: its p, its adjusted p when the analysis gave one, its n and events. */
export function testText(f) {
  const parts = [f.pAdj != null ? `${pText(f.p)}, adjusted ${pText(f.pAdj)}` : pText(f.p)];
  if (fin(f.n)) parts.push(`n = ${fmtNum(f.n, 0)}${fin(f.events) ? `, ${fmtNum(f.events, 0)} events` : ''}`);
  if (fin(f.k)) parts.push(`${fmtNum(f.k, 0)} studies`);
  return parts.filter(Boolean).join('; ');
}
export { day as runDay };
