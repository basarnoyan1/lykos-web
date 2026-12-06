// Changes › Data (plan v1, screen "Changes"): every step of the project's data as one table row (Change, Cells, By, When), its cells before
// and after in the right pane, and Undo. The steps and cells are read from the folder's history (lib/cell-changes.mjs, lib/vcs.mjs); Undo is
// the history's restore of the step's sections from the commit before it, offered while no later step changed those sections, after the
// project is committed (so the undo is itself a step that can be undone). The folder history list stays as Changes › History.
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_html$emptyState as emptyState } from "../boot.mjs";
import { dataTable, wireDataTable } from '../lib/data-table.mjs';
import { repoOf } from '../lib/vcs-watch.mjs';
import { changeRecords } from '../lib/round-log.mjs';
import { dataSteps, undoBlockers, mayHoldAppEdits, cellDiff, sectionsAt, CELL_SECTIONS, PROJECT } from '../lib/cell-changes.mjs';
import { lib_dialog$confirmAsk as confirmAsk } from "../boot.mjs";
import { lib_ui_actions$inspectorActions as inspectorActions } from "../boot.mjs";
import { lib_dates$when as when, lib_dates$plural as plural } from "../boot.mjs";
import { store$get as get, store$need as need, store$persist as persist, store$reloadFromDisk as reloadFromDisk } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { schema$FIELDS as FIELDS } from "../boot.mjs";
import { lib_cells$columnsOf as columnsOf } from "../boot.mjs";

const COUNT_FIRST = 30;   // steps whose cells are counted when the page opens (newest first); an older one is counted when it is chosen
const states = new Map();   // folder → { steps, byOf, cells: Map(step key → rows), pick, busy, note }
const keyOf = s => `${s.from}>${s.to}`;
const st = folder => { if (!states.has(folder)) states.set(folder, { steps: null, byOf: new Map(), atOf: new Map(), cells: new Map(), pick: null, busy: '', note: '' }); return states.get(folder); };
let mounted = null;   // { folder, el, ctx }

/** The rows of a step: from the history, or for the newest step, against the project as it is now. */
async function cellsOf(folder, step) {
  const s = st(folder), k = keyOf(step);
  if (s.cells.has(k)) return s.cells.get(k);
  const repo = repoOf(folder);
  let after;
  if (step.to === 'working' && folder !== activeFolder()) { s.cells.set(k, null); return null; }   // a folder other than the open project's: its unsaved side is not known here
  if (step.to === 'working') { await need(...CELL_SECTIONS); const now = get(); after = Object.fromEntries(CELL_SECTIONS.map(x => [x, now[x]])); }
  else after = await sectionsAt(repo, step.to, CELL_SECTIONS.filter(x => !step.sections || step.sections.includes(x)));
  const before = await sectionsAt(repo, step.from, Object.keys(after).length || step.to === 'working' ? CELL_SECTIONS.filter(x => x in after) : []);
  const rows = cellDiff(before, after);
  s.cells.set(k, rows);
  return rows;
}

async function load(folder, redraw) {
  const s = st(folder), repo = repoOf(folder);
  s.note = '';
  try {
    const [log, records] = await Promise.all([repo.log({ limit: 2000 }), changeRecords(folder).catch(() => [])]);
    s.steps = dataSteps(log);
    for (const r of records) if (r?.what && !r.undone) { if (r.by) s.byOf.set(r.what, r.by); if (r.at) s.atOf.set(r.what, r.at); }
  } catch (e) { s.steps = []; s.note = `The history could not be read: ${e.message}`; }
  redraw();
  // the newest steps' cells, one at a time, the table drawn again as each is known
  for (const step of (s.steps || []).slice(0, COUNT_FIRST)) {
    if (mounted?.folder !== folder) return;
    try { await cellsOf(folder, step); } catch { s.cells.set(keyOf(step), null); }
    redraw();
  }
}

const SECTION_NAMES = { values: 'Study values', participants: 'Patient rows', cellProofs: 'Proofs', papers: 'Studies', templates: 'Tables', outputs: 'Outputs', customFields: 'Fields' };
const label = step => step.what || 'Edits in Lykos';
const studyLabel = (s, id) => (s.papers || []).find(p => p.id === id)?.label || (id === 'present-case' ? 'Present case' : id);
function fieldLabel(s, row) {
  if (row.kind === 'patient') return columnsOf(s, 'patients').find(c => c.id === row.field)?.name || row.field;
  const own = [...(s.customFields || []), ...(s.templates || []).flatMap(t => t.columns || [])].find(c => c.id === row.field);
  return own?.label || FIELDS.find(f => f.id === row.field)?.label || row.field;
}
const shownValue = v => (v == null ? 'Blank' : v === '' ? 'Blank' : v);

/** Changes › Data drawn into `el`; answers the way to stop it. */
export function mountDataChanges(el, { folder, ctx }) {
  mounted = { folder, el, ctx };
  const s = st(folder);
  const redraw = () => { if (mounted?.folder === folder && mounted.el === el) draw(el, folder, ctx); };
  if (!s.steps) { el.innerHTML = emptyState({ icon: 'clock', title: 'Reading the history' }); load(folder, redraw); } else draw(el, folder, ctx);
  return () => { if (mounted?.el === el) mounted = null; };
}

function draw(el, folder, ctx) {
  const s = st(folder);
  if (!s.steps?.length) {
    el.innerHTML = `<div class="chg-empty">${emptyState({ icon: 'clock', title: s.note ? 'History not read' : 'No data changes', detail: s.note || '' })}</div>`;
    return;
  }
  const by = step => (step.kind === 'change' && s.byOf.get(step.what)) || (step.to === 'working' ? '' : step.by || '');
  const count = step => { const r = s.cells.get(keyOf(step)); return r === undefined ? null : r === null ? null : r.length; };
  const rows = s.steps.filter(step => step.to !== 'working' || s.cells.get(keyOf(step))?.length).map(step => ({ data: step, open: keyOf(step), attrs: keyOf(step) === s.pick ? { 'aria-current': 'true' } : {} }));
  el.innerHTML = `<div class="panel chg-data"><div class="panel-body tight">${s.busy ? `<p class="meta" role="status">${esc(s.busy)}</p>` : ''}${dataTable({ id: 'chg-data', label: 'Data changes', overflow: false, search: true, tools: false,
    onRow: id => { s.pick = id; draw(el, folder, ctx); ctx?.openDetails?.(); ctx?.refreshDetails?.(); const step = s.steps.find(x => keyOf(x) === id); if (step && !s.cells.has(id)) cellsOf(folder, step).then(() => { draw(el, folder, ctx); ctx?.refreshDetails?.(); }).catch(() => {}); },
    columns: [
      { key: 'what', label: 'Change', cell: x => esc(label(x)), sort: x => label(x) },
      { key: 'cells', label: 'Cells', num: true, cell: x => { const n = count(x); return n == null ? '' : esc(n.toLocaleString('en-US')); }, sort: x => count(x) ?? -1 },
      { key: 'by', label: 'By', cell: x => esc(by(x)), sort: x => by(x) },
      { key: 'at', label: 'When', cell: x => esc(when(x.at)), sort: x => x.at || '' },
    ], rows })}</div></div>`;
  wireDataTable(el, 'chg-data', { say: ctx?.say });
}

/** The right pane: the chosen step's cells, before and after, and Undo. */
export function inspectData(ctx) {
  const folder = mounted?.folder, s = folder && st(folder), step = s?.steps?.find(x => keyOf(x) === s.pick);
  if (!step) return [];
  const cells = s.cells.get(keyOf(step)), now = get();
  const blockers = step.to === 'working' ? [] : undoBlockers(s.steps, step);
  const table = cells === undefined ? '<p class="meta">Reading</p>' : cells === null ? '<p class="meta">Not read</p>' : !cells.length ? '<p class="meta">No study value or patient cell</p>'
    : `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${cells.some(c => c.kind === 'patient') ? 'Patient or study' : 'Study'}</th><th>Field</th><th>Before</th><th>After</th><th>Change</th></tr></thead><tbody>${
      cells.slice(0, 500).map(c => `<tr><td>${esc(c.kind === 'patient' ? c.label || c.row : studyLabel(now, c.study))}</td><td>${esc(fieldLabel(now, c))}</td><td>${esc(shownValue(c.before))}</td><td>${esc(shownValue(c.after))}</td><td>${esc(c.change)}</td></tr>`).join('')}</tbody></table></div>${cells.length > 500 ? `<p class="meta">First 500 of ${cells.length.toLocaleString('en-US')}</p>` : ''}`;
  const mixed = mayHoldAppEdits(step, s.atOf.get(step.what));
  const sections = (step.sections || []).map(k => SECTION_NAMES[k] || k).join(', ');
  return [{ title: label(step), meta: cells ? plural(cells.length, 'cell') : '',
    html: `<dl class="props"><dt>When</dt><dd>${esc(when(step.at))}</dd>${sections ? `<dt>Sections</dt><dd>${esc(sections)}</dd>` : ''}${mixed ? `<dt>Also counts</dt><dd>${esc(step.to === 'working' ? 'Edits in Lykos not yet saved as a version' : `Edits in Lykos until ${when(step.toAt)}`)}</dd>` : ''}${blockers.length ? `<dt>Changed since by</dt><dd>${esc(blockers.slice(0, 3).join('; '))}${blockers.length > 3 ? `, ${blockers.length - 3} more` : ''}</dd>` : ''}</dl>
      ${inspectorActions({ label: 'Change', id: 'chg-undo-acts', actions: [{ id: 'chg-undo', label: 'Undo', icon: 'undo', role: 'secondary', disabled: !!(blockers.length || s.busy) }] })}${table}`,
    wire: el => { el.querySelector('#chg-undo')?.addEventListener('click', () => undoStep(folder, step, ctx)); } }];
}

async function undoStep(folder, step, ctx) {
  const s = st(folder), repo = repoOf(folder), n = s.cells.get(keyOf(step))?.length;
  const mixed = mayHoldAppEdits(step, s.atOf.get(step.what));
  const detail = n != null ? `${plural(n, 'cell')} ${n === 1 ? 'goes' : 'go'} back to before${mixed ? ', edits in Lykos among them' : ''}` : '';
  if (!await confirmAsk(`Undo "${label(step)}"?`, { detail, confirm: 'Undo' })) return;
  s.busy = 'Undoing'; ctx?.rerender?.();
  try {
    if (folder === activeFolder()) await persist();
    // the project as it is now becomes a commit, so this undo can itself be undone, and the step's sections are checked against it
    await repo.commit({ message: `Before undoing: ${label(step)}`, by: 'You' });
    const steps = dataSteps(await repo.log({ limit: 2000 }));
    const fresh = steps.find(x => x.from === step.from);
    const sections = fresh?.sections || [];
    const blockers = fresh ? undoBlockers(steps, fresh) : ['not found'];
    if (!fresh || !sections.length || blockers.length) { ctx?.say?.(`Not undone: changed since by ${blockers.join('; ') || 'a later step'}`); return; }
    const r = await repo.restore(step.from, { paths: sections.map(k => `${PROJECT}#${k}`), by: 'You' });
    if (!r.restored.length) { ctx?.say?.(`Not undone: ${r.skipped[0]?.why || 'nothing was restored'}`); return; }
    if (folder === activeFolder()) await reloadFromDisk();   // the open project reads the restored sections, as History's restore of an answer does
    ctx?.say?.(`Undone: ${label(step)} (${plural(r.restored.length, 'section')})`);
  } catch (e) { ctx?.say?.(`Not undone: ${e.message}`); }
  finally { s.busy = ''; s.steps = null; s.cells.clear(); s.pick = null; if (mounted?.folder === folder) mountDataChanges(mounted.el, { folder, ctx }); ctx?.refreshDetails?.(); }
}
