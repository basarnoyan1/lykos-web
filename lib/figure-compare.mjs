// Make a figure's Compare groups, in the app only (plan §4.15j, "Compare groups"): two columns of the figure's data, the tests they allow
// (lib/test-choice.mjs: the checks, the one recommended and why, the ones left out and the check that ruled each out), and the chosen
// test run by lib/dataset-analysis.mjs runAnalysis, the Datasets page's own, each following its R function. Its tables, its sentence and
// its strip or scatter stand on the page; Download gives the test's tables. The summary page never registers it: nothing is fitted there.
import { tableModel } from './results-figure-kinds.mjs';
import { testChoice, TESTS } from './test-choice.mjs';
import { runAnalysis } from './dataset-analysis.mjs';
import { analysisSvg } from './analysis-svg.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";

const col = (table, label) => table.columns.find(c => c.label === label) || null;
const level = v => { const t = String(v ?? '').trim(); return t && !/^(nr|na|n\/a|not reported)$/i.test(t) && !/;\s*\S/.test(t) ? t : null; };
// the outcome a comparison is usually of: an age, a follow-up, a dose or size, a score; never the year a paper came out

const SHORT = { mw: 'Mann–Whitney U', kw: 'Kruskal–Wallis', fisher: 'Fisher exact', chi: 'Chi-square', pearson: 'Pearson', spearman: 'Spearman', kendall: 'Kendall' };
const FIELDS = [
  { key: 'y', head: 'Outcome', type: 'any', prefer: [/^age\b|\bage$/i, /follow|dose|volume|size|score|duration|survival|months|smcr|smd|change/i, /^(?!.*year)/i, /./].map(re => c => c.type === 'number' && re.test(c.label)) },
  // coded: a text column offered by default only when it has 2 to 30 values (lib's settle), so never Study, one group a study
  { key: 'by', head: 'Compared by', type: 'any', coded: true, prefer: [/strategy|treatment|group|^arm|modality|resection|design|class|sex|blind/i, c => c.type === 'text'] },
  // the tests these two columns allow, the recommended first; the choice falls back to it when the columns change
  { key: 'test', head: 'Test', choicesOf: (table, picks) => {
    const c = testChoice(table, col(table, picks.y), col(table, picks.by));
    // short names, so a choice fits its select (a 34 px field of the settings' column); the summary line names the test in full
    const rec = c.tests.find(t => t.recommended), name = t => SHORT[t.id] || t.label;
    // the recommended is 'auto' (it follows the columns), and answers to its own id and names too (the assistant's arrange_page)
    return [['auto', rec ? `${name(rec)} (recommended)` : 'Recommended', rec ? [rec.id, rec.label] : []], ...c.tests.filter(t => !t.recommended).map(t => [t.id, name(t), [t.label]])];
  } },
];

const tableHtml = t => `${t.title ? `<p class="meta">${esc(t.title)}</p>` : ''}<table class="out-table"><thead><tr>${t.header.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>`
  + `<tbody>${t.rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;
const list = (head, items) => (items.length ? `<p class="meta">${esc(head)}</p><ul class="rv-test-list">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '');

function compare(table, rows, ch, C) {
  const Y = C(ch.y), B = C(ch.by);
  if (!Y || !B || Y.id === B.id) return { error: 'Compare groups needs an outcome and a second column to compare it by' };
  const choice = testChoice(table, Y, B, rows);
  // the groups the checks kept (a group of one value left out): the test takes the same rows
  if (choice.groups) rows = rows.filter(r => choice.groups.includes(level(r.cells[B.id])));
  if (choice.error) return { error: `${choice.error}.${choice.note ? ` ${choice.note}` : ''}` };
  const test = choice.tests.find(t => t.id === ch.test) || choice.tests.find(t => t.recommended);
  // the dataset runAnalysis takes: the two columns, a text one as categories, a row coded in several groups left out (as the checks did)
  const type = c => (c.type === 'number' ? 'number' : 'category');
  const d = { id: 'figure', name: table.label, columns: [Y, B].map(c => ({ id: c.id, label: c.label, type: type(c) })),
    rows: rows.map(r => Object.fromEntries([Y, B].map(c => [c.id, c.type === 'number' ? r.cells[c.id] ?? null : level(r.cells[c.id])]))) };
  let res;
  try { res = runAnalysis(d, test.kind, test.inputs, test.options); } catch (err) { return { error: err.message }; }
  const main = res.tables.at(-1) && res.tables.length > 1 ? res.tables[1] : res.tables[0];
  const head = main.header.map((h, i) => [h || (i ? '' : 'Statistic'), i ? 'text' : 'text']);
  const notes = [res.method, ...(choice.ecological ? [`Each row is a ${table.unit}, so this compares ${table.unit.endsWith('y') ? `${table.unit.slice(0, -1)}ies` : `${table.unit}s`}, not the patients in them; for an effect with its variance, Analysis's subgroup analysis or meta-regression weights each ${table.unit}.`] : []), ...(res.warnings || [])].filter(Boolean);
  const m = tableModel({ title: `${test.label}: ${choice.question}`, head, rows: main.rows, refs: main.rows.map(() => []), notes, source: `${table.label}, ${res.n?.used ?? rows.length} used` });
  const plot = res.plot ? sanitizeSvg(analysisSvg(res.plot, { width: 640 })) : '';
  const chosen = test.recommended ? `${test.label}, recommended: ${choice.why}` : `${test.label}, chosen; recommended: ${choice.tests.find(t => t.recommended)?.label}. ${choice.why}`;
  const html = `<p>${esc(res.sentence || '')}</p>${res.tables.map(tableHtml).join('')}${plot ? `<figure class="chart-fig"><div class="chart-svg">${plot}</div></figure>` : ''}`
    + list('What the data allowed', choice.checks) + list('Not offered', choice.left.map(x => `${x.label}: ${x.why}`));
  return { m, press: { result: { columns: [], rows: [], refs: [] }, chart: { type: 'table' } }, html, summary: `${chosen}${choice.note ? ` ${choice.note}` : ''}` };
}

export const compareKind = { id: 'compare', label: 'Compare groups (tests)', file: 'table', fields: FIELDS, build: compare };
export { TESTS };
