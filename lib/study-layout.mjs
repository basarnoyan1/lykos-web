// A study's page laid out from its extracted values, for the summary page's Studies (viewer/results-viewer.mjs) and the app's study page
// (views/study-page.mjs): the values in sections by what they are about, a field and its twin once, the arms as a table and the outcomes
// as a table. `table(label, head, rows, sticky)` draws a table where the page stands (the caller's scrolling region). Moved whole from the
// viewer on 22 Nov 2026, so both pages read a study the same way.
import { lib_text$esc as esc } from "../boot.mjs";
import { fieldParts, bare, given, isIndication } from './results-study-filters.mjs';

// a study's own values in sections by what they are about: the column's id and name read by kind, the rest is the design
// a study's facts in the protocol's reading order: who, what was done and to whom it was compared, how the trial was built, how it was run
// and reported (UX review item 13: Funding and Country sat under Design); a field the others do not name last
const SECTIONS = [['Population', /indicat|diagnos|populat|\bage\b|female|\bmale|\bsex\b|patient|participant|inclusion/i], ['Intervention and sham', /procedur|sham|stimul|interven|compar|surg|washout|carry|device|target|dose/i],
  ['Design', /design|random|crossover|parallel|registr|countr|setting|cent(re|er)|follow/i], ['Conduct', /blind|assessor|fund|sponsor|endpoint|adverse|conflict/i], ['Other', /./]];
const HIDDEN = /^(study|column)$/i;

/**
 * A field and its twin are one fact on a study's page (the UX review of 18 Nov 2026, item 3: "Design" and "Design (coded)", "Randomized
 * (n)" and "Randomized, count (n)", "Age" and "Age, value (years)", "Sham phase (weeks)" and "Sham phase weeks"): twins are named alike once
 * "(coded)", a bracketed unit, a closing unit word, "count", "value" and "percent" go. The row takes the plainest name; its value is
 * the coded one, the other under it only when it says something else.
 */
const twinKey = r => bare(r).toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\b(count|value|percent)\b/g, ' ').replace(/[,%]/g, ' ')
  .replace(/\s+(weeks|months|years|days|hours|n)\s*$/, ' ').replace(/\s+/g, ' ').trim();
const isCoded = r => /\(coded\)\s*$/i.test(bare(r)) || /_code(d)?$/i.test(r.col);
export function twinsOnce(rows) {
  const by = new Map(); for (const r of rows) { const k = twinKey(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  // the name: one without a comma ("Age", not "Age, value (years)"), then one that carries its unit ("Sham phase (weeks)"), then the shortest
  const rank = r => { const t = bare(r); return (t.includes(',') ? 1000 : 0) + (/\(/.test(t) ? 0 : 100) + t.length; };
  // a reading the value already holds ("63.6" beside "63.6 (7 of 11)") says nothing more; without a code the fullest reading is the value
  const low = r => String(r.text).trim().toLowerCase(), same = (a, b) => low(a).startsWith(low(b));
  return [...by.values()].map(xs => {
    const main = xs.find(isCoded) || [...xs].sort((a, b) => low(b).length - low(a).length)[0], named = xs.filter(r => !isCoded(r)).sort((a, b) => rank(a) - rank(b))[0] || main;
    return { main, label: bare(named).replace(/\s*\(coded\)\s*$/i, ''), also: xs.filter(r => r !== main && !same(main, r)) };
  });
}
export function studyLayout(s, table) {
  const rows = s.values.flatMap(g => g.rows.map(r => ({ ...r, ...fieldParts(r) })));
  const plain = twinsOnce(rows.filter(r => !r.entry && !r.arm && !HIDDEN.test(r.col) && !isIndication(r) && given(r.text)));
  const sectionOf = ({ main: r }) => SECTIONS.findIndex(([, re]) => re.test(`${r.col.replace(/_/g, ' ')} ${bare(r)}`));
  const sections = SECTIONS.map(([name], i) => [name, plain.filter(t => sectionOf(t) === i)]);
  // arms: a column by arm (its size, its harms); the arm named by its size column's words up to their gloss
  const armRows = rows.filter(r => r.arm && !r.entry), arms = [...new Set(rows.filter(r => r.arm).map(r => r.arm))].sort((a, b) => parseInt(a.slice(3)) - parseInt(b.slice(3)));
  const nameCol = armRows.find(r => /^arm_?n$|^arm$/i.test(r.col))?.col;
  const armName = a => { const t = given(armRows.find(r => r.arm === a && r.col === nameCol)?.text); return t ? t.split(/\s*[,(]/)[0] : a.replace('arm', 'Arm '); };
  const armCols = [...new Set(armRows.map(r => r.col))].sort((a, b) => (b === nameCol) - (a === nameCol));
  // the arm as reported ("Sham STN (n=13)") names its row; the outcomes below name it short
  const others = armCols.filter(c => c !== nameCol), fullName = a => given(armRows.find(r => r.arm === a && r.col === nameCol)?.text) || armName(a);
  const armTable = arms.length ? table(`Arms of ${s.label}`, ['Arm', ...others.map(c => bare(armRows.find(r => r.col === c)))],
    arms.map(a => `<tr><td>${esc(fullName(a))}</td>${others.map(c => `<td>${esc(given(armRows.find(r => r.arm === a && r.col === c)?.text) || '–')}</td>`).join('')}</tr>`)) : '';
  // outcomes: an entry a block of rows, an arm a row, its baseline, end and change as mean (SD), n
  const byEntry = new Map(); for (const r of rows.filter(r => r.entry)) { if (!byEntry.has(r.entry)) byEntry.set(r.entry, []); byEntry.get(r.entry).push(r); }
  const pick = (xs, re, arm) => given((xs.find(r => re.test(r.col) && (!arm || r.arm === arm)) || xs.find(r => re.test(r.col) && given(r.text)))?.text);
  // a value's note ("6.12 (improvement, a decrease from baseline; …)") is left to All extracted values: the table keeps the number
  const lead = t => (t.length > 24 ? t.replace(/\s*[(;].*$/s, '') : t);
  const stat = (xs, arm, k) => { const m = lead(pick(xs, new RegExp(`${k}_mean$`), arm)), sd = pick(xs, new RegExp(`${k}_(sd|dispersion)$`), arm), n = pick(xs, new RegExp(`${k}_n$`), arm);
    return [m && `${m}${sd ? ` (${sd})` : ''}`, n && `n ${n}`].filter(Boolean).join(', '); };
  const STATS = [['Baseline', xs => a => stat(xs, a, 'baseline')], ['End', xs => a => stat(xs, a, 'end')], ['Change', xs => a => stat(xs, a, 'change')], ['Responders', xs => a => pick(xs.filter(r => r.arm === a), /responders$/)]];
  const blocks = [...byEntry.values()].map(xs => {
    const own = a => xs.filter(r => r.arm === a), cells = arms.filter(a => own(a).length).map(a => [a, STATS.map(([, f]) => f(own(a))(a))]).filter(([, v]) => v.some(Boolean));
    return { name: pick(xs, /outcome$/), scale: pick(xs, /instrument$/), time: pick(xs, /time$/), rater: pick(xs, /rater$/), cells };
  }).filter(b => b.name || b.scale || b.cells.length);
  const used = STATS.map((_, i) => blocks.some(b => b.cells.some(([, v]) => v[i])));
  const outRows = blocks.flatMap(b => { const n = Math.max(1, b.cells.length), head = `<td rowspan="${n}">${esc(b.name || b.scale)}${b.rater ? `<span class="meta">, ${esc(b.rater.toLowerCase())}</span>` : ''}</td><td rowspan="${n}">${esc(b.scale || '–')}</td><td rowspan="${n}">${esc(b.time || '–')}</td>`;
    const line = ([a, v]) => `<td>${esc(armName(a))}</td>${v.map((x, i) => (used[i] ? `<td>${esc(x || '–')}</td>` : '')).join('')}`;
    return b.cells.length ? b.cells.map((c, i) => `<tr>${i ? '' : head}${line(c)}</tr>`) : [`<tr>${head}<td>–</td>${used.map(u => (u ? '<td>–</td>' : '')).join('')}</tr>`]; });
  const outTable = blocks.length ? table(`Outcomes of ${s.label}`, ['Outcome', 'Scale', 'Time', 'Arm', ...STATS.filter((_, i) => used[i]).map(([k]) => k)], outRows, true) : '';
  return { sections: sections.filter(([, xs]) => xs.length), armTable, outTable, outcomes: blocks.length };
}
