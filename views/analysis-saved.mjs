// Saved analyses (DIALOGS #9, #10): every computed result the project keeps (pooled, survival, dataset, advanced, propensity,
// diagnostic, network, from chat), as one table: the page Analysis opens on (plan v1). A row opens its result in the right pane
// ("Result": its note, warnings, computed fields, inputs and population), which holds Export (the full record as JSON).
import { store$get as get, store$projectGeneration as projectGeneration } from "../boot.mjs";
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_dates$plural as plural, lib_dates$day as day } from "../boot.mjs";
import { lib_ui_components$sentenceLabel as sentenceLabel, lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { dataTable, wireDataTable } from '../lib/data-table.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { lib_outcomes$outcomes as outcomes, lib_outcomes$analysisOf as analysisOf, lib_outcomes$timepointsOf as timepointsOf, lib_outcomes$slotId as slotId, lib_outcomes$setAnalysis as setAnalysis } from "../boot.mjs";
import { lib_research_ledger$researchRecords as researchRecords } from "../boot.mjs";
import { analysisSources } from '../lib/dataset-analysis-core.mjs';
import { analysisRegistry, readAnalysisResult } from '../lib/research-copilot.mjs';
import { resultFields } from './analysis-readiness.mjs';
import { resultVersions } from '../lib/result-versions.mjs';
import { keyResults, effectText, pText } from '../lib/key-results.mjs';
import { updatesItself } from '../lib/auto-rerun-state.mjs';

const SIZE = 25;
let shown = null, generation = null;   // the result in Details
const sync = () => { if (generation !== projectGeneration()) { generation = projectGeneration(); shown = null; } };

/** How many results are saved, counted as the registry lists them but without judging each one current (the list asks on every paint). */
export const savedCount = s => ['datasetAnalyses', 'advancedAnalyses', 'propensityAnalyses'].reduce((n, k) => n + (s[k] || []).length, 0)
  + [s.survival, s.dta, s.nma?.result].filter(Boolean).length + researchRecords(s, { type: 'survival' }).length
  + outcomes(s).reduce((n, o) => n + timepointsOf(s, o.id).filter(t => analysisOf(s, slotId(o.id, t.id))).length, 0);
// A kept dataset analysis is named by its result (Table 1, Logistic regression), not by the method sentence the registry carries.
const rowsOf = s => { const sources = new Map(analysisSources(s).map(d => [d.id, d.name])), kept = new Map((s.datasetAnalyses || []).map(a => [`dataset:${a.id}`, a.result?.title]));
  const named = { 'survival:saved': 'Time to event', 'dta:saved': 'Diagnostic accuracy', 'nma:saved': 'Network meta-analysis' };
  const cap = t => (t ? String(t)[0].toUpperCase() + String(t).slice(1) : t);
  return analysisRegistry(s).map(r => ({ ...r, title: cap(named[r.id] || kept.get(r.id) || r.title), source: sources.get(r.datasetId) || sentenceLabel(r.family) })); };

export const hasSaved = s => savedCount(s) > 0;
export const savedLine = s => plural(savedCount(s), 'analysis', 'analyses');
export function savedPage(newAnalysis = null) {
  return { title: 'Analyses', actions: newAnalysis ? [{ id: 'an-new', label: 'New analysis', icon: 'plus', role: 'primary', run: newAnalysis }] : [] };
}

// A row's result: the first test the key results read from it (lib/key-results.mjs), its effect, else its test line.
const resultsOf = s => { let all = []; try { all = keyResults(s).findings; } catch { /* no key results */ }
  return id => { const want = id === 'survival:saved' ? f => f.source === 'survival' : id.startsWith('pooled:') ? f => f.id === `pooled.${id.slice(7)}` : null;
    const f = want && all.find(want); if (!f) return '';
    return f.effect ? effectText({ ...f.effect, of: '' }) : f.pAdj != null ? pText(f.pAdj) : f.p != null ? pText(f.p) : ''; }; };

/** Saved analyses as one table (plan v1): Analysis, Data, Result, State; a row opens its result in the right pane. */
export function renderSaved(el, ctx) {
  sync();
  const s = get(), rows = rowsOf(s), result = resultsOf(s);
  if (!rows.length) { el.innerHTML = '<p class="meta">No saved analyses yet.</p>'; return; }
  const open = id => { shown = id; ctx.rerender(); ctx.openDetails?.(); ctx.refreshDetails?.(); };
  const dataOf = r => [r.source !== r.title ? r.source : '', r.n != null ? `n = ${r.n}` : ''].filter(Boolean).join(', ');
  el.innerHTML = `<div class="panel"><div class="panel-body tight">${dataTable({ id: 'an-saved', label: 'Saved analyses', cls: 'an-res', overflow: false, search: rows.length > SIZE, tools: false, pageSize: SIZE, noun: 'analyses', onRow: open,
    columns: [
      { key: 'title', label: 'Analysis', cell: r => uiLink({ label: r.title, attrs: { 'data-saved-open': r.id } }), sort: r => r.title || '' },
      { key: 'data', label: 'Data', cell: r => esc(dataOf(r) || '—'), sort: r => dataOf(r) },
      { key: 'result', label: 'Result', cell: r => esc(result(r.id) || '—'), sort: r => result(r.id) },
      { key: 'state', label: 'State', cell: r => esc(statusOf(r.id, r.status)), sort: r => statusOf(r.id, r.status) },
    ], rows: rows.map(r => ({ data: r, open: r.id, attrs: { 'data-saved': r.id, ...(r.id === shown ? { 'aria-current': 'true' } : {}) } })) })}</div></div>`;
  wireDataTable(el, 'an-saved', { say: ctx.say });
  el.querySelectorAll('[data-saved-open]').forEach(b => b.onclick = e => { e.stopPropagation?.(); open(b.dataset.savedOpen); });
}
/** Writes a saved analysis's full record as JSON. */
async function exportSaved(id, say) {
  try { await saveFile(JSON.stringify(readAnalysisResult(get(), { id, includeScript: true }), null, 2), 'analysis-result.json', 'application/json'); say?.('Exported'); }
  catch (error) { say?.(error.message); }
}

// what a status reads as here: a result the window updates by itself (lib/auto-rerun.mjs) is Updating, not waiting for a press
const STATUS = { current: 'Current', stale: 'Changed', untracked: 'Not tracked', unknown: 'Unchecked' };
const statusOf = (id, status) => (updatesItself(versionKey(id), status) ? 'Updating' : STATUS[status] || sentenceLabel(status || ''));
/** The result versions' key (lib/result-versions.mjs) of a saved analysis's id, or '' when it keeps none. */
const versionKey = id => (id === 'survival:saved' ? 'survival' : id === 'dta:saved' ? 'dta' : id === 'nma:saved' ? 'nma' : id.startsWith('pooled:') ? `analysis:${id.slice(7)}`
  : /^(?:dataset|advanced|propensity):/.test(id) ? id : '');
/** The page a saved analysis is run from, when this page has one. */
const homeOf = id => (id === 'survival:saved' ? { select: 'survival' } : id.startsWith('pooled:') ? { slot: id.slice(7) } : null);
/** The project with version `data` of `key` in place of the live result, to read the key results as they were. */
function withResult(s, key, data) {
  if (key === 'survival') return { ...s, survival: data };
  const t = { ...s, analyses: { ...(s.analyses || {}) } };
  setAnalysis(t, key.slice(9), data);
  return t;
}
/** The tests a result reports, as the key results read them (lib/key-results.mjs): [{ id, title, effect, test }]. */
function testsOf(s, id) {
  const want = id === 'survival:saved' ? f => f.source === 'survival' : id.startsWith('pooled:') ? f => f.id === `pooled.${id.slice(7)}` : null;
  if (!want) return [];
  try { return keyResults(s).findings.filter(want).map(f => ({ id: f.id, title: f.title, effect: f.effect ? effectText({ ...f.effect, of: '' }) : '', test: f.pAdj != null ? `adjusted ${pText(f.pAdj)}` : pText(f.p), significant: f.significant })); }
  catch { return []; }
}
// a test's value: its effect and test line, and below it the run before's when one is kept, with a change of significance named
const value = (t, b, prevAt) => `${t.effect ? `${esc(t.effect)}<br>` : ''}${esc(t.test)}${b === undefined ? ''
  : `<br><span class="meta">${esc(`Before, ${day(prevAt)}: ${b ? b.test : 'not reported'}${b && b.significant !== t.significant ? `; ${t.significant ? 'now significant' : 'no longer significant'}` : ''}`)}</span>`}`;

/** Details: the result chosen from a row: what it found, read as the slide reads it, beside the run before when one is kept. */
export function savedInspect({ open, say } = {}) {
  sync();
  if (!shown) return [];
  const s = get();
  let r; try { r = readAnalysisResult(s, { id: shown }); } catch { shown = null; return []; }
  const key = versionKey(shown), versions = key ? resultVersions(s, key) : [], prev = versions.length > 1 ? versions.at(-2) : null, last = versions.at(-1);
  const now = testsOf(s, shown), before = prev ? new Map(testsOf(withResult(s, key, prev.data), shown).map(t => [t.id, t])) : null;
  const n = r.n ?? r.result?.n, events = r.result?.events;
  const facts = [['Run', r.at ? day(r.at) : ''], ['Patients', n != null && Number.isFinite(Number(n)) ? Number(n).toLocaleString('en') : ''],
    ['Events', Number.isFinite(Number(events)) && events != null ? String(events) : ''],
    ...(last?.author === 'Lykos' ? [['Updated', [day(last.at), last.summary].filter(Boolean).join(', ')]] : []),
    ...(r.warnings || []).map((w, i) => [i ? '' : 'Warnings', String(w)])].filter(([, v]) => v);
  const home = homeOf(shown);
  // one list, one label column: the run's facts, then each test (a disclosure below lines up with the labels)
  const rows = [...facts.map(([k, v]) => [esc(k), esc(v)]), ...now.map(t => [esc(t.title), value(t, before ? before.get(t.id) || null : undefined, prev?.at)])];
  return [{ title: 'Result', meta: statusOf(shown, r.status), html: `<dl class="props">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    ${now.length ? '' : resultFields(r.result)}
    <p>${home && open ? uiLink({ label: 'Open analysis', icon: 'analysis', attrs: { 'data-saved-home': '' } }) : ''} ${uiLink({ label: 'Export', icon: 'export', attrs: { 'data-saved-export': '' } })}</p>
    ${disclosure({ title: 'Stored fields', body: resultFields(now.length ? { ...r.result, inputs: r.inputs, options: r.options } : { inputs: r.inputs, options: r.options }) })}`,
    wire: el => { const b = el.querySelector('[data-saved-home]'); if (b) b.onclick = () => open(home);
      const x = el.querySelector('[data-saved-export]'), id = shown; if (x) x.onclick = () => exportSaved(id, say); } }];
}
