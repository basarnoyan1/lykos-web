// Which tests a pair of columns allows (the owner, 19 Nov 2026: the app "should be able to also help with anova, kruskal wallis etc as
// well and automatically detect which data combinations allow which … so should help us to choose"). Pure: it reads the two columns of
// a table (the rows of Make a figure's source, lib/figure-data.mjs, or a dataset's) and answers the tests that fit, the one recommended
// and why, and the tests left out with the check that ruled each out. The tests themselves are lib/dataset-analysis.mjs runAnalysis's
// (two-groups, several-groups, association, correlation), each following its R function (lib/stats-tests.mjs); nothing is computed
// twice. The checks are the ones a statistician reads first: the number of groups, the values in each, Shapiro–Wilk in each group
// (n 3 to 5,000; above 50 a group's mean is near normal whatever its shape), Levene's test of equal spread, and the expected counts of
// a cross-table (Cochran: every expected count at least 5 for the chi-square test).
import { shapiroWilk, leveneTest } from './stats-tests.mjs';
import { chiSquareTest } from './stats-tables.mjs';

const ALPHA = 0.05, LARGE = 50;
const plural = (n, unit) => `${n} ${n === 1 ? unit : unit.endsWith('y') ? `${unit.slice(0, -1)}ies` : `${unit}s`}`;
const fmtP = p => (p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`);
const isNum = v => typeof v === 'number' && Number.isFinite(v);
// a cell coded with more than one value ("Crossover; Parallel"): the row is in two groups, which a test cannot take
const several = v => /;\s*\S/.test(String(v ?? ''));
const level = v => { const t = String(v ?? '').trim(); return t && !/^(nr|na|n\/a|not reported)$/i.test(t) ? t : null; };

/**
 * The groups of a number by a text column: [{ name, values }], in name order, and the rows left out (no value, no group, or a group of
 * several values).
 */
export function groupsOf(rows, y, by) {
  const map = new Map(); let left = 0, multi = 0;
  for (const r of rows) {
    const v = r.cells[y.id], g = level(r.cells[by.id]);
    if (g && several(g)) { multi++; continue; }
    if (!isNum(v) || !g) { left++; continue; }
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(v);
  }
  const groups = [...map].map(([name, values]) => ({ name, values })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { groups, left, multi };
}

/** A cross-table of two text columns: { rows: names, cols: names, counts: [[n]] } and the rows left out. */
export function crossOf(rows, a, b) {
  const pairs = []; let left = 0, multi = 0;
  for (const r of rows) {
    const x = level(r.cells[a.id]), y = level(r.cells[b.id]);
    if ((x && several(x)) || (y && several(y))) { multi++; continue; }
    if (!x || !y) { left++; continue; }
    pairs.push([x, y]);
  }
  const sort = xs => [...new Set(xs)].sort((p, q) => p.localeCompare(q, undefined, { numeric: true }));
  const rn = sort(pairs.map(p => p[0])), cn = sort(pairs.map(p => p[1]));
  const counts = rn.map(x => cn.map(y => pairs.filter(p => p[0] === x && p[1] === y).length));
  return { rows: rn, cols: cn, counts, left, multi };
}

/** Whether a group's values may be taken as from a normal distribution: { ok, why } (why: the check, for the reader). */
function normalOf(g) {
  const n = g.values.length;
  if (n > LARGE) return { ok: true, why: `${g.name}: ${n} values, enough for its mean to be near normal` };
  if (n < 3) return { ok: false, why: `${g.name}: ${n} ${n === 1 ? 'value' : 'values'}, too few to check normality` };
  const sw = shapiroWilk(g.values);
  if (!sw || !Number.isFinite(sw.p)) return { ok: false, why: `${g.name}: normality could not be checked (every value the same)` };
  return sw.p < ALPHA ? { ok: false, why: `${g.name}: not normal (Shapiro–Wilk ${fmtP(sw.p)})` } : { ok: true, why: `${g.name}: Shapiro–Wilk ${fmtP(sw.p)}` };
}

const T = {
  welch: { label: 'Welch t test', kind: 'two-groups', options: { test: 'welch' } },
  student: { label: 'Student t test', kind: 'two-groups', options: { test: 'student' } },
  mw: { label: 'Mann–Whitney U test', kind: 'two-groups', options: { test: 'mann-whitney' } },
  anova: { label: 'One-way ANOVA', kind: 'several-groups', options: { test: 'anova' } },
  wanova: { label: 'Welch ANOVA', kind: 'several-groups', options: { test: 'welch' } },
  kw: { label: 'Kruskal–Wallis test', kind: 'several-groups', options: { test: 'kruskal' } },
  chi: { label: 'Chi-square test', kind: 'association', options: { test: 'chisq' } },
  fisher: { label: 'Fisher exact test', kind: 'association', options: { test: 'fisher' } },
  pearson: { label: 'Pearson correlation', kind: 'correlation', options: { method: 'pearson' } },
  spearman: { label: 'Spearman correlation', kind: 'correlation', options: { method: 'spearman' } },
  kendall: { label: 'Kendall correlation', kind: 'correlation', options: { method: 'kendall' } },
};
export const TESTS = T;

/**
 * The tests columns `y` and `by` of `table` allow: { question, tests: [{ id, label, kind, options, inputs, recommended }], recommended (an
 * id), why (the reason for it), left: [{ label, why }], checks: [string], note (rows left out), ecological, error }. `y` and `by` are
 * columns { id, label, type: 'number' | 'text' }; `rows` defaults to the table's.
 */
export function testChoice(table, y, by, rows = table.rows) {
  if (!y || !by) return { error: 'Choose two columns', tests: [], left: [] };
  // a row that is a study (or its outcome, arm or scale) is a summary of patients: comparing those compares studies
  const ecological = /^(study|outcome entry|arm|scale)$/.test(table.unit || '');
  const base = { ecological, checks: [], left: [], tests: [] };
  const pick = (ids, rec, why) => ({ ...base, tests: ids.map(id => ({ id, ...T[id], recommended: id === rec })), recommended: rec, why });
  const leftOut = (o, label, why) => { o.left.push({ label, why }); return o; };
  const noteOf = (left, multi, unit) => [left ? `${plural(left, unit)} without both values left out.` : '',
    multi ? `${multi} coded in more than one group left out: a test needs each in one group.` : ''].filter(Boolean).join(' ');

  // a number by groups
  if (y.type === 'number' && by.type === 'text') {
    const all = groupsOf(rows, y, by), { left, multi } = all;
    // a group of one value has no spread: it is left out, and said, so the others can be compared
    const thin = all.groups.filter(g => g.values.length < 2), groups = all.groups.filter(g => g.values.length >= 2), k = groups.length;
    const note = [noteOf(left, multi, table.unit || 'row'), thin.length ? `${thin.length === 1 ? 'A group' : `${thin.length} groups`} of one value left out: ${thin.map(g => g.name).join(', ')}.` : ''].filter(Boolean).join(' ');
    if (k < 2) return { ...base, error: `${by.label} needs at least two groups of two or more ${plural(2, table.unit || 'row').slice(2)} with a ${y.label.toLowerCase()}`, note };
    const normals = groups.map(normalOf), normal = normals.every(x => x.ok);
    const lev = leveneTest(groups), equal = !lev || !Number.isFinite(lev.p) || lev.p >= ALPHA;
    const checks = [`${k} groups, ${groups.map(g => `${g.name} ${g.values.length}`).join(', ')}.`, ...normals.map(x => x.why),
      lev && Number.isFinite(lev.p) ? `Levene's test of equal spread ${fmtP(lev.p)}${equal ? '' : ': the spreads differ'}.` : ''].filter(Boolean);
    const notNormal = normals.filter(x => !x.ok).map(x => x.why).join('; ');
    let o;
    if (k === 2) {
      const ids = normal ? (equal ? ['welch', 'student', 'mw'] : ['welch', 'mw']) : ['mw'];
      o = pick(ids, normal ? 'welch' : 'mw', normal ? 'Both groups near normal: the Welch t test, which does not assume equal spread.'
        : `A group is not normal or too small to tell, so the rank test: ${notNormal}.`);
      if (!normal) { leftOut(o, T.welch.label, notNormal); leftOut(o, T.student.label, notNormal); } else if (!equal) leftOut(o, T.student.label, 'It assumes equal spread, which Levene\'s test rejects.');
      leftOut(o, 'ANOVA and Kruskal–Wallis', 'With two groups they are the t test and the Mann–Whitney test.');
    } else {
      const ids = normal ? (equal ? ['anova', 'wanova', 'kw'] : ['wanova', 'kw']) : ['kw'];
      o = pick(ids, normal ? (equal ? 'anova' : 'wanova') : 'kw', normal ? (equal ? 'Every group near normal with equal spread: one-way ANOVA, Tukey\'s comparisons after.'
        : 'Every group near normal, the spreads differ: Welch ANOVA, Games–Howell comparisons after.')
        : `A group is not normal or too small to tell, so the rank test, Dunn's comparisons after: ${notNormal}.`);
      if (!normal) { leftOut(o, T.anova.label, notNormal); leftOut(o, T.wanova.label, notNormal); } else if (!equal) leftOut(o, T.anova.label, 'It assumes equal spread, which Levene\'s test rejects.');
      leftOut(o, 't tests between pairs', `With ${k} groups, many pairwise tests inflate false positives; the comparisons after the test adjust for them.`);
    }
    o.tests.forEach(t => { t.inputs = { y: y.id, group: by.id }; });
    return { ...o, question: `${y.label} by ${by.label.toLowerCase()}`, checks, note, groups: groups.map(g => g.name) };
  }
  // two text columns
  if (y.type === 'text' && by.type === 'text') {
    const c = crossOf(rows, by, y), note = noteOf(c.left, c.multi, table.unit || 'row');
    if (c.rows.length < 2 || c.cols.length < 2) return { ...base, error: 'Each column needs at least two values', note };
    const chi = chiSquareTest(c.counts), ex = chi?.expected?.flat() || [], low = ex.filter(e => e < 5).length;
    const checks = [`${c.rows.length} × ${c.cols.length} table of ${c.counts.flat().reduce((a, b) => a + b, 0)}.`,
      ex.length ? `Smallest expected count ${Math.min(...ex).toFixed(1)}; ${low} of ${ex.length} below 5.` : ''].filter(Boolean);
    const o = low ? pick(['fisher'], 'fisher', 'Some expected counts are below 5, so the exact test.') : pick(['chi', 'fisher'], 'chi', 'Every expected count is at least 5: the chi-square test.');
    if (low) leftOut(o, T.chi.label, `${low} of ${ex.length} expected counts below 5; its p would not be reliable.`);
    o.tests.forEach(t => { t.inputs = { row: by.id, col: y.id }; });
    return { ...o, question: `${y.label} by ${by.label.toLowerCase()}`, checks, note };
  }
  // two numbers
  if (y.type === 'number' && by.type === 'number') {
    const pts = rows.filter(r => isNum(r.cells[y.id]) && isNum(r.cells[by.id])), n = pts.length;
    const note = noteOf(rows.length - n, 0, table.unit || 'row');
    if (n < 4) return { ...base, error: `A correlation needs at least four ${plural(2, table.unit || 'row').slice(2)} with both numbers; ${n} have them`, note };
    const nx = normalOf({ name: by.label, values: pts.map(r => r.cells[by.id]) }), ny = normalOf({ name: y.label, values: pts.map(r => r.cells[y.id]) });
    const normal = nx.ok && ny.ok, checks = [`${n} with both numbers.`, nx.why, ny.why];
    const o = pick(normal ? ['pearson', 'spearman', 'kendall'] : ['spearman', 'kendall'], normal ? 'pearson' : 'spearman',
      normal ? 'Both near normal: Pearson\'s r.' : `One is not normal, so a rank correlation: ${[nx, ny].filter(x => !x.ok).map(x => x.why).join('; ')}.`);
    if (!normal) leftOut(o, T.pearson.label, [nx, ny].filter(x => !x.ok).map(x => x.why).join('; '));
    o.tests.forEach(t => { t.inputs = { x: by.id, y: y.id }; });
    return { ...o, question: `${y.label} against ${by.label.toLowerCase()}`, checks, note };
  }
  // a text outcome by a number: the groups are the outcome's
  return testChoice(table, by, y, rows);
}
