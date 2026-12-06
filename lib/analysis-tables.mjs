// The Analysis page's results tables, built one way (the owner, 28 Nov 2026: every Analysis table interactive, as Explore's are): each is a
// cellTable (lib/data-table.mjs), so a header sorts it, Columns hides a column and More copies or downloads what is shown. A test across
// groups is asked first as the question it answers ("Do the subgroups differ?"), with the significance mark Explore uses.
import { lib_text$esc as esc } from "../boot.mjs";
import { cellTable, htmlTable, tableId, sigOf, sigMark, sigLegend } from './data-table.mjs';

/** A results table drawn as html (`<table>` with a head), made one a reader sorts, filters and copies, with the legend of its p marks; html
 *  without a head, or with no rows, is returned as drawn. */
export function resultsTable(id, label, html) { const r = htmlTable(html, { id: tableId(id), label }); return r ? `${r.html}${r.sig ? sigLegend({ adjust: '' }) : ''}` : html; }

/** A p value as a number, or null where there is none (null, '', NaN): never 0 for a missing p. */
export const pNumber = p => (p === null || p === undefined || p === '' || !Number.isFinite(Number(p)) ? null : Number(p));

/** The question a test across groups answers, then its statistic and p, marked when p < 0.05: html for a line over the table. */
export function differLine(what, stat, p, pText, tail = '') {
  const sig = sigOf(pNumber(p));
  return `Do the ${esc(what)} differ? ${esc(stat)}, p = ${esc(pText)}${sigMark(sig)}${esc(tail)}`;
}

/**
 * The table of a subgroup analysis: a row per subgroup with its counts, its pooled estimate and its I². `counts` [{ label, values }],
 * `est` { label, values, lo, hi, text(i) }, `i2` the I² values (percent).
 */
export function subgroupTable({ key, levels, counts, est, i2 }) {
  const fmt = (x, d = 1) => (x == null || !Number.isFinite(Number(x)) ? '' : Number(x).toFixed(d));
  return cellTable({ id: tableId('an-sub', key), label: 'Subgroups', file: `Subgroups ${key}`,
    head: [{ label: 'Subgroup', cls: 'grow', cellCls: 'grow' }, ...counts.map(c => ({ label: c.label })), { label: est.label }, { label: 'I²' }],
    rows: levels.map((l, i) => [esc(l), ...counts.map(c => ({ html: esc(c.values[i] ?? ''), sort: Number(c.values[i]) })),
      { html: esc(est.text(i)), sort: Number(est.values[i]) }, { html: i2[i] == null ? '' : `${fmt(i2[i])}%`, sort: Number(i2[i]) }]) });
}
