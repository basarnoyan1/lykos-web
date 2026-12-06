// Explorer › Patients (v1 plan, Analysis › Explorer): patients counted by two fields, picked as Rows and Columns, from each patient once or
// from every report (lib/patient-counts.mjs). Save as table keeps the same query in Tables and figures, so the saved table is made from
// the data as this one is. Loaded with the first look at the view.
import { store$get as get, store$update as update } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';
import { validateSpec, saveOutput, newOutputId } from '../lib/output-spec.mjs';
import { DATA, countColumns, countTable, countSpec } from '../lib/patient-counts.mjs';

const pick = { rows: '', cols: '', from: 'patients' };
let memo = null;   // the countable columns of one state and data choice
let shown = null;   // the table on screen: what Save as table keeps
const columnsNow = s => { if (memo?.s !== s || memo.from !== pick.from) memo = { s, from: pick.from, cols: countColumns(s, pick.from) }; return memo.cols; };
export const resetCounts = () => { pick.rows = ''; pick.cols = ''; pick.from = 'patients'; memo = null; shown = null; };

/** The first column that is not a yes or no for the rows, the first yes or no (else the next column) for the columns. */
function chosen(cols) {
  const by = id => cols.find(c => c.id === id);
  const rows = by(pick.rows) || cols.find(c => !c.binary) || cols[0];
  const cols2 = by(pick.cols) && pick.cols !== rows?.id ? by(pick.cols) : cols.find(c => c.binary && c !== rows) || cols.find(c => c !== rows);
  return [rows, cols2];
}

export function renderCounts(el, ctx) {
  const s = get(), cols = columnsNow(s);
  if (cols.length < 2) {
    el.innerHTML = emptyState({ icon: 'patients', title: 'No patient fields to count', detail: 'Counts need two patient columns with a few fixed values each.',
      actions: [{ id: 'syn-pc-empty-patients', label: 'Patients', icon: 'patients', primary: true }] });
    el.querySelector('#syn-pc-empty-patients')?.addEventListener('click', () => ctx.go('patients'));
    shown = null; return;
  }
  const [r, c] = chosen(cols), t = countTable(s, r, c, pick.from);
  const options = list => list.map(x => [x.id, x.label]);
  // three pickers, as the plan draws them ("Rows: Strategy"): a column's name can be long, so a menu of names, not a select as wide as the longest
  const data = DATA.find(([k]) => k === pick.from)?.[1] || DATA[0][1];
  const bar = uiBar({ kind: 'tools', id: 'syn-pc-tools', label: 'Count patients by',
    actions: [{ picker: true, id: 'syn-pc-rows', label: 'Rows', value: `Rows: ${r.label}` },
      { picker: true, id: 'syn-pc-cols', label: 'Columns', value: `Columns: ${c.label}` },
      { picker: true, id: 'syn-pc-from', label: 'Data', value: `Data: ${data}` }] });
  const num = v => `<td class="num">${esc(String(v))}</td>`;
  const table = `<table class="ui-dt syn-pc-table"><thead><tr>${t.head.map((h, i) => `<th scope="col"${i ? ' class="num"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${t.rows.map(x => `<tr><th scope="row">${esc(x[0])}</th>${x.slice(1).map(num).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">${esc(t.foot[0])}</th>${t.foot.slice(1).map(num).join('')}</tr></tfoot></table>`;
  el.innerHTML = `<div class="syn-pc">${bar}${tableRegion({ label: `Patients by ${r.label} and ${c.label}`, html: table, sticky: true })}</div>`;
  const menu = (id, k, list, now) => el.querySelector(`#${id}`)?.addEventListener('click', e => showMenu(e.currentTarget, list.map(([v, label]) => ({ label, checked: v === now,
    run: () => { pick[k] = v; if (k === 'rows' && pick.cols === v) pick.cols = ''; ctx.rerender(); } })), { minWidth: 220, focusChecked: true }));
  menu('syn-pc-rows', 'rows', options(cols), r.id); menu('syn-pc-cols', 'cols', options(cols.filter(x => x.id !== r.id)), c.id); menu('syn-pc-from', 'from', DATA, pick.from);
  shown = { r, c, from: pick.from };
}

/** Save as table (the title bar's action): the count query on screen, kept in Tables and figures, with Undo. */
export function saveCounts(rerender) {
  if (!shown) return;
  const v = validateSpec({ ...countSpec(shown.r, shown.c, shown.from), id: newOutputId() }, get());
  if (!v.ok) return;
  const point = undoPoint();
  update(st => { saveOutput(st, v.spec, { author: 'You', message: 'Saved from Analysis, Explorer' }); return st; });
  offerUndo(point, `Added to Tables and figures: ${v.spec.title}`, () => rerender());
}
