// A kept survival analysis's results as result rows (lib/result-rows.mjs shape, family "survival"; work queue row 90, a case-series paper's
// Table 2): one row per group and statistic, so a table of survival estimates is a query over `results` (run "analyses",
// lib/results-source.mjs) and not numbers copied into a file. Rows by group (term, measure, stats):
//   Median                       median survival time            n, events, estimate (null when not reached)
//   At <t>                       survival, %                     n, events up to t, estimate, lo, hi (log-log), at_risk, time
//   Restricted mean to <tau>     restricted mean survival time   n, events, estimate, lo, hi, se, time
//   Median follow-up             reverse Kaplan–Meier            n, estimate, q1, q3
// and, grouped, one Log-rank row (statistic, df, p). Every row holds `dropped` (patients in the analysis's rows left out for a missing
// input) and `outside` (rows its filter does not keep), and its note names the reasons, so a footnote reads them. Pure.
import { rmstOf, survivalAt, reverseKm } from './km-js.mjs';

// labels of the statistics this family adds to the registry's (lib/result-rows.mjs STATS, which every run's columns follow, so they are kept
// apart and named only where survival rows are read)
export const SURVIVAL_STATS = Object.freeze({ n: ['Patients', 0], at_risk: ['At risk', 0], time: ['Time', 1], dropped: ['Patients left out', 0], outside: ['Patients outside the rows', 0] });

const listOf = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : String(v).split(/[,;\s]+/)).map(Number).filter(x => Number.isFinite(x) && x > 0);

/** The survival options read strictly: { times, rmst, reverse, ci }. Throws a reader's message. */
export function survivalOptions(o = {}) {
  const times = [...new Set(listOf(o.times))].sort((a, b) => a - b), rmst = [...new Set(listOf(o.rmst))].sort((a, b) => a - b);
  const ci = o.ci == null || o.ci === '' ? 'log-log' : String(o.ci);
  if (ci !== 'log-log') throw new Error(`Interval "${ci}": the survival analysis gives log-log intervals (survfit conf.type = "log-log")`);
  return { times, rmst, reverse: o.reverse === true || o.reverse === 'yes' || o.reverse === 'true', ci };
}

const f1 = x => (x == null ? '' : (Math.round(x * 10) / 10).toFixed(1));
const pct = x => (x == null ? null : 100 * x);
// one decimal beside an interval ("11.7 (11.1–12.0)"); a value alone drops a trailing ".0" ("100", "28"), as a case-series paper's Table 2 prints them
const m1 = x => (x == null ? '' : String(Math.round(x * 10) / 10));
const withCi = (e, lo, hi) => (e == null ? 'Not estimable' : lo == null || hi == null ? m1(e) : `${f1(e)} (${f1(lo)}–${f1(hi)})`);

/** Each group's estimates at the options' times and taus, and the reverse Kaplan–Meier, once: { tables, at, rmst, follow }. */
export function survivalTables(km, rows, opts, unit = '') {
  const u = unit ? ` (${unit})` : '', groups = km.by;
  const at = new Map(groups.map(g => [g.group, opts.times.map(t => survivalAt(g, t) || { time: t, surv: null, lo: null, hi: null, nRisk: 0, events: null })]));
  const rm = new Map(groups.map(g => [g.group, opts.rmst.map(tau => rmstOf(g.steps, tau, g.maxTime))]));
  const follow = opts.reverse ? new Map([...groups.map(g => [g.group, reverseKm(rows.filter(r => r.group === g.group))]), ...(groups.length > 1 ? [['All', reverseKm(rows)]] : [])]) : null;
  const tables = [];
  if (opts.times.length) tables.push({ title: 'Survival at each time', header: ['Group', `Time${u}`, 'Survival, % (95% CI)', 'At risk', 'Events'],
    rows: groups.flatMap(g => at.get(g.group).map(x => [g.group, String(x.time), withCi(pct(x.surv), pct(x.lo), pct(x.hi)), String(x.nRisk), x.events == null ? '' : String(x.events)])) });
  if (opts.rmst.length) tables.push({ title: 'Restricted mean survival time', header: ['Group', `Up to${u}`, `Restricted mean${u} (95% CI)`],
    rows: groups.flatMap(g => rm.get(g.group).map(x => [g.group, String(x.tau), withCi(x.est, x.lo, x.hi)])) });
  if (follow) tables.push({ title: 'Median follow-up (reverse Kaplan–Meier)', header: ['Group', `Median${u}`, 'Quartiles'],
    rows: [...follow].map(([g, x]) => [g, x.median == null ? 'Not reached' : f1(x.median), x.q1 == null ? '' : `${f1(x.q1)} to ${x.q3 == null ? 'not reached' : f1(x.q3)}`]) });
  return { tables, at, rmst: rm, follow };
}

/** The result rows of one run of the survival analysis (kmRun's estimate and the tables above). */
export function survivalResultRows({ km, lr, rows, opts, excluded = [], outside = 0, extra, unit = '', labels = {}, grouped = false }) {
  const out = [], dropped = excluded.length, reasons = [...new Set(excluded.flatMap(x => x.reasons || []))];
  const note = [dropped ? `${dropped} left out: ${reasons.join('; ')}` : '', outside ? `${outside} outside the analysis's rows` : ''].filter(Boolean).join('. ');
  const base = { dropped, outside };
  const push = (group, term, measure, kind, stats, text = '') => out.push({ id: `${group}|${term}`, analysis: '', title: labels.event || '', section: 'primary', kind, set: '', group, term,
    measure, order: out.length, stats: Object.fromEntries(Object.entries({ ...stats, ...base }).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))),
    texts: text ? { ci_text: text } : {}, note, text: '', nums: [], labels: { ...(labels.time ? { time: labels.time } : {}), ...(unit ? { unit } : {}) } });
  for (const g of km.by) {
    const n = g.n, events = g.events;
    push(g.group, 'Median', 'Median survival time', 'descriptive', { n, events, estimate: g.median.est ?? undefined }, g.median.est == null ? 'Not reached' : m1(g.median.est));
    for (const x of extra.at.get(g.group) || []) push(g.group, `At ${x.time}`, 'Survival, %', 'descriptive',
      { n, events: x.events ?? undefined, estimate: pct(x.surv) ?? undefined, lo: pct(x.lo) ?? undefined, hi: pct(x.hi) ?? undefined, at_risk: x.nRisk, time: x.time }, withCi(pct(x.surv), pct(x.lo), pct(x.hi)));
    for (const x of extra.rmst.get(g.group) || []) push(g.group, `Restricted mean to ${x.tau}`, 'Restricted mean survival time', 'descriptive',
      { n, events, estimate: x.est ?? undefined, lo: x.lo ?? undefined, hi: x.hi ?? undefined, se: x.se ?? undefined, time: x.tau }, withCi(x.est, x.lo, x.hi));
  }
  if (extra.follow) for (const [g, x] of extra.follow) push(g, 'Median follow-up', 'Median follow-up, reverse Kaplan–Meier', 'descriptive', { n: x.n, estimate: x.median ?? undefined, q1: x.q1 ?? undefined, q3: x.q3 ?? undefined }, x.median == null ? 'Not reached' : m1(x.median));
  if (grouped && lr?.p != null) push('All', 'Log-rank', 'Log-rank test', 'test', { statistic: lr.chisq, d1: lr.df, p: lr.p });
  return out;
}

/**
 * The project's single saved survival analysis (s.survival, R's survival through lib/survival-run.mjs) read as result rows of the same
 * family, so it is the first analysis of the list `results` run "analyses" reads (named "survival"), without writing to it: per group the
 * median, survival at each landmark (log-log interval, number at risk), the restricted mean at each tau and the reverse Kaplan–Meier median
 * follow-up, and the log-rank test across groups. A result kept before ext.km existed gives none.
 */
export function slotSurvivalRows(sv) {
  const ext = sv?.ext, km = ext?.km;
  if (!km || !Array.isArray(km.by)) return [];
  const out = [], z = 1.959963984540054, pct = x => (typeof x === 'number' ? 100 * x : undefined), num = x => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  const outside = num(ext.population?.outside) ?? 0, dropped = Array.isArray(ext.population?.excluded) ? ext.population.excluded.length : num(ext.population?.dropped) ?? 0;
  const push = (group, term, measure, kind, stats, text = '') => out.push({ id: `${group}|${term}`, analysis: '', title: ext.groupName || '', section: 'primary', kind, set: '', group, term, measure,
    order: out.length, stats: Object.fromEntries(Object.entries({ ...stats, dropped, outside }).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))), texts: text ? { ci_text: text } : {}, note: '', text: '', nums: [], labels: {} });
  for (const g of km.by) {
    const n = num(g.n), events = num(g.events), med = g.median || {};
    push(g.group, 'Median', 'Median survival time', 'descriptive', { n, events, estimate: num(med.est), lo: num(med.lo), hi: num(med.hi) }, med.est == null ? 'Not reached' : withCi(med.est, med.lo, med.hi));
    for (const x of g.survival || []) {
      const est = x.beyond ? undefined : pct(x.surv);
      push(g.group, `At ${x.time}`, 'Survival, %', 'descriptive', { n, events, estimate: est, lo: x.beyond ? undefined : pct(x.lo), hi: x.beyond ? undefined : pct(x.hi), at_risk: num(x.nRisk), time: x.time },
        x.beyond ? 'Not estimable' : withCi(pct(x.surv), pct(x.lo), pct(x.hi)));
    }
    for (const t of ext.rmst?.byTau || []) {
      const r = (t.groups || []).find(y => y.group === g.group);
      if (!r || r.beyond || typeof r.rmst !== 'number') continue;
      const lo = typeof r.lo === 'number' ? r.lo : typeof r.se === 'number' ? Math.max(0, r.rmst - z * r.se) : undefined, hi = typeof r.hi === 'number' ? r.hi : typeof r.se === 'number' ? Math.min(t.tau, r.rmst + z * r.se) : undefined;
      push(g.group, `Restricted mean to ${t.tau}`, 'Restricted mean survival time', 'descriptive', { n, events, estimate: r.rmst, lo, hi, se: num(r.se), time: t.tau }, withCi(r.rmst, lo, hi));
    }
  }
  for (const r of [...(ext.reverse?.by || []), ...(ext.reverse?.overall ? [ext.reverse.overall] : [])]) push(r.group, 'Median follow-up', 'Median follow-up, reverse Kaplan–Meier', 'descriptive',
    { n: num(r.n), estimate: num(r.median), lo: num(r.lo), hi: num(r.hi) }, r.median == null ? 'Not reached' : withCi(r.median, r.lo, r.hi));
  const lr = ext.tests?.logrank;
  if (lr && typeof lr.p === 'number') push('All', 'Log-rank', 'Log-rank test', 'test', { statistic: num(lr.chisq), d1: num(lr.df), p: lr.p });
  return out;
}
