// The Datasets view's Analyse page: choose an analysis, its variables and
// options, run it, and keep the result with the project (lib/dataset-analysis.mjs).
// A kept result reopens as it was; one whose columns have changed since is
// marked stale. The source is a dataset or the patient table.
import { lib_paging$PAGE_SIZE as PAGE_SIZE, lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { store$onProjectClose as onProjectClose, store$get as get } from "../boot.mjs";
import { lib_dates$when as day, lib_dates$plural as plural } from "../boot.mjs";
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { analysisDocx, analysisXlsx } from '../lib/analysis-downloads.mjs';
import { addonJournalStyles } from '../lib/addons.mjs';
import { printProfile, printTokens, tableStyle, validAppearance, publicationSvg } from '../lib/output-appearance.mjs';
import { printSettings, wirePrintSettings } from '../lib/print-settings.mjs';
import { figurePanel, showFigure } from '../lib/figure.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import {
  ANALYSES, analysisOf, columnsFor, levelsOf, runAnalysis, analysisSvg, analysisEntry, keepAnalysis, removeAnalysis,
  savedFor, isStale, resultCsv, baselineVariables, offeredColumns, offeredFor,
} from '../lib/dataset-analysis.mjs';
import { columnChoice, wireColumnChoice } from '../lib/column-choice.mjs';
const fold = x => String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
// Columns in their order, those sharing a label prefix ("Symptom: …", three or more) gathered under it at the first one's place.
function groupsOf(cols) {
  const head = c => { const m = /^([^:]{2,60}):\s/.exec(c.label || ''); return m ? m[1] : ''; };
  const n = new Map(); for (const c of cols) { const h = head(c); if (h) n.set(h, (n.get(h) || 0) + 1); }
  const out = [], at = new Map();
  for (const c of cols) {
    const h = n.get(head(c)) >= 3 ? head(c) : '';
    if (!h) { const last = out[out.length - 1]; if (last && !last[0]) last[1].push(c); else out.push(['', [c]]); continue; }
    if (!at.has(h)) { at.set(h, [h, []]); out.push(at.get(h)); }
    at.get(h)[1].push(c);
  }
  return out;
}
import { loadReplayEngine } from '../lib/primary-replay.mjs';
import { mountResultTables, openPatientsUsed } from './dataset-result-tables.mjs';
import { lib_ui_components$sentenceLabel as sentenceLabel, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { PATIENT_SOURCE } from '../lib/dataset-analysis-core.mjs';
import { resultSources } from '../lib/result-sources.mjs';
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd } from "../boot.mjs";
import { copyText } from '../lib/clipboard.mjs';
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { wireDownload } from '../lib/figure.mjs';
import { rerenderForm } from '../lib/form-rerender.mjs';
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';

const byDataset = new Map();   // datasetId -> { kind, inputs, options, result, savedId }
onProjectClose(() => byDataset.clear());
const transient = new WeakMap();
const stateOf = d => {
  const cache = d.transient ? transient : byDataset, key = d.transient ? d : d.id;
  if (!cache.has(key)) cache.set(key, { appearance: d.transient && validAppearance(d.appearance) ? d.appearance : undefined, kind: 'table1', inputs: {}, options: {}, result: null, savedId: null });
  return cache.get(key);
};
export function showKeptAnalysis(a, d = { id: a.datasetId }) {
  const st = stateOf(d);
  Object.assign(st, { kind: a.kind, inputs: structuredClone(a.inputs || {}), options: structuredClone(a.options || {}),
    result: a.result, appearance: a.appearance, savedId: a.id, error: null, replayNotice: null, run: null, pending: false, token: (st.token || 0) + 1 });
}
const fileName = s => String(s || 'analysis').replace(/[^\w.-]+/g, '_').slice(0, 60);

/**
 * The analysis the page has configured for dataset `d`, as the readiness check and a frozen proposal read it
 * (views/analysis-readiness.mjs): the method's own inputs, and every option with the value Run would use.
 */
export function analysisArgs(d) {
  const st = stateOf(d), spec = analysisOf(st.kind);
  if (st.kind === 'table1' && st.inputs.variables == null) st.inputs.variables = baselineVariables(d);
  const inputs = Object.fromEntries(Object.entries(st.inputs).filter(([k, v]) => v != null && spec.inputs.some(i => i.key === k)));
  const options = {};
  for (const o of spec.options || []) { const v = st.options[o.key] ?? (o.number ? o.default : o.choices[0][0]); if (v != null && v !== '') options[o.key] = v; }
  return { datasetId: d.id, method: st.kind, inputs: structuredClone(inputs), options };
}

/** Draws the Analyse page for dataset `d` into `el`. `changed` is told after an edit of the analysis (the readiness report it held is gone). */
export function renderAnalyse(el, d, hooks = {}) {
  const { changed, sourceField = '', onSource, advancedMethods = [], onAdvanced } = hooks;
  const st = stateOf(d), spec = analysisOf(st.kind);
  if (st.kind === 'table1' && st.inputs.variables == null) st.inputs.variables = baselineVariables(d);
  const prediction = st.kind.startsWith('prediction-'), columnSplit = prediction && st.options.split === 'column';
  const visibleInput = input => !prediction || !['partition', 'development', 'validation'].includes(input.key) || columnSplit;
  const visibleOption = option => !columnSplit || !['fraction', 'seed'].includes(option.key);
  const kept = savedFor(d.id), choices = new Map(), pagers = new Map(), pickCols = new Map();
  st.pages ||= {};
  const slice = (key, list, label) => {
    const result = pageOf(list, st.pages[key] || 1, PAGE_SIZE);
    st.pages[key] = result.page;
    const id = 'da-pages-' + key;
    const bar = pager({ id, page: result.page, pages: result.pages, size: PAGE_SIZE, total: list.length, label });
    if (bar) pagers.set(key, { id, bar });
    return result.items;
  };
  // A pick list of a usual dataset never pages: every choice is in the select, long lists grouped by the label's prefix ("Symptom: Headache").
  // A wide one (over WHOLE columns, a 30,000-column export) pages as before, so the page never draws every column at once.
  const WHOLE = 300;
  const paged = (key, list, label, keep = null) => { if (list.length <= WHOLE) return list; const shown = slice(key, list, label); const k = keep != null && !shown.includes(keep) && list.find(c => c === keep); return k ? [k, ...shown] : shown; };
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);   // the rest of a grouped name starts a label: "dimension 1" is "Dimension 1"
  const options = (list, value) => list.map(([id, name]) => '<option value="' + esc(id) + '"' + (id === value ? ' selected' : '') + '>' + esc(name) + '</option>').join('');
  const grouped = (cols, value) => groupsOf(cols).map(([head, members]) => head
    ? `<optgroup label="${esc(head)}">${options(members.map(c => [c.id, cap(c.label.slice(head.length + 2))]), value)}</optgroup>`
    : options(members.map(c => [c.id, c.label]), value)).join('');
  const field = (title, control, key) => { const label = '<label class="field"><span>' + esc(title) + '</span>' + control + '</label>'; return key && pagers.has(key) ? '<div>' + label + pagers.get(key).bar + '</div>' : label; };
  const keptPage = slice('kept', kept.slice().reverse(), 'kept analyses');
  const groups = [...new Set(ANALYSES.map(a => a.group))];
  const colSelect = (inp, value) => {
    const cols = offeredFor(d, inp.role, value);
    if (value && !cols.some(c => c.id === value)) { value = null; st.inputs[inp.key] = null; }
    const shown = paged(inp.key, cols, inp.label, cols.find(c => c.id === value));
    return `<select data-in="${inp.key}" data-form-key="input-${inp.key}" aria-label="${esc(inp.label)}">${inp.optional || !value ? `<option value="">${inp.optional ? 'None' : 'Choose'}</option>` : ''}${grouped(shown, value)}</select>`;
  };
  const inputHtml = inp => {
    const v = st.inputs[inp.key];
    if (inp.levelOf) {
      const of = st.inputs[inp.levelOf], lv = of ? levelsOf(d, of) : [];
      if (lv.length && !lv.includes(v)) st.inputs[inp.key] = inp.defaultLevel === 'first' ? lv[0] : lv[lv.length - 1];
      return field(inp.label, `<select data-in="${inp.key}" data-form-key="input-${inp.key}" aria-label="${esc(inp.label)}"${lv.length ? '' : ' disabled'}>${options(lv.map(l => [l, l]), st.inputs[inp.key])}</select>`);
    }
    if (inp.multi) {
      const baseline = st.kind === 'table1' ? new Set(baselineVariables(d)) : null;
      const was = new Set(Array.isArray(v) ? v : []);
      const cols = columnsFor(d, inp.role).filter(c => (offeredColumns(d).has(c.id) || was.has(c.id)) && (!baseline || baseline.has(c.id) || was.has(c.id)) && !Object.entries(st.inputs).some(([k, x]) => k !== inp.key && x === c.id));
      const ids = new Set(cols.map(c => c.id));
      choices.set(inp.key, ids);
      const chosen = new Set((Array.isArray(v) ? v : []).filter(id => ids.has(id)));
      st.inputs[inp.key] = [...chosen];
      // a long list is one field that names the chosen columns and opens a searchable list (lib/column-choice.mjs; owner, 4 Dec 2026: no
      // walls of checkboxes); a short one stays a row of boxes, one press each
      if (cols.length > 12) { pickCols.set(inp.key, cols); return columnChoice({ id: `da-pick-${inp.key}`, label: inp.label, columns: cols, chosen: [...chosen] }); }
      const box = c => `<label class="cr-check da-variable-option" data-find="${esc(fold(c.label))}"><input type="checkbox" data-multi="${inp.key}" data-form-key="multi-${inp.key}-${esc(c.id)}" value="${esc(c.id)}"${chosen.has(c.id) ? ' checked' : ''}><span>${esc(c.label)}</span></label>`;
      const body = groupsOf(paged(inp.key, cols, inp.label)).map(([head, members]) => head
        ? `<div class="da-variable-group" role="group" aria-label="${esc(head)}"><h4 class="da-variable-title">${esc(head)}</h4><div class="da-variable-grid">${members.map(c => box({ ...c, label: cap(c.label.slice(head.length + 2)) })).join('')}</div></div>`
        : `<div class="da-variable-grid">${members.map(box).join('')}</div>`).join('');
      return `<div class="da-variables" role="group" aria-labelledby="da-label-${inp.key}">${uiBar({ kind: 'head', label: inp.label, id: `da-head-${inp.key}`, lead: { title: inp.label, level: 'h3', id: `da-label-${inp.key}` }, status: { id: `da-count-${inp.key}`, text: `${chosen.size} of ${cols.length} selected`, ch: 24 },
        actions: [{ id: `da-all-${inp.key}`, label: 'Select all', disabled: chosen.size === cols.length, attrs: { 'data-choose-variables': inp.key, 'data-choice': 'all', 'data-form-key': `all-${inp.key}`, 'aria-label': `Select all ${inp.label.toLowerCase()}` } },
          { id: `da-none-${inp.key}`, label: 'Clear', disabled: !chosen.size, attrs: { 'data-choose-variables': inp.key, 'data-choice': 'none', 'data-form-key': `none-${inp.key}`, 'aria-label': `Clear ${inp.label.toLowerCase()}` } }] })}${cols.length > 12 ? uiBar({ kind: 'tools', label: `Find ${inp.label.toLowerCase()}`, id: `da-find-${inp.key}`, filters: [{ type: 'search', id: `da-q-${inp.key}`, label: `Find ${inp.label.toLowerCase()}`, placeholder: 'Find a column', value: st.find?.[inp.key] || '' }] }) : ''}<div class="da-variable-list" role="region" aria-label="${esc(inp.label)} options" tabindex="0">${body || '<span class="meta">No suitable columns</span>'}</div>${pagers.get(inp.key)?.bar || ''}</div>`;
    }
    return field(inp.label, colSelect(inp, v), inp.key);
  };
  // A categorical predictor in a regression chooses its reference level; a numeric moderator of a GLMM meta-regression its unit (per 10…).
  const REF_KINDS = ['linear', 'logistic', 'poisson', 'glmm-metareg'];
  const refHtml = () => {
    if (!REF_KINDS.includes(st.kind)) return '';
    const columns = new Map(d.columns.map(c => [c.id, c]));
    const chosen = (st.inputs.predictors || []).map(id => columns.get(id)).filter(Boolean), numeric = c => c.type === 'number' || c.type === 'integer';
    const cats = chosen.filter(c => !numeric(c)), units = st.kind === 'glmm-metareg' ? chosen.filter(numeric) : [];
    st.inputs.refs ||= {};
    if (units.length) st.inputs.per ||= {};
    return cats.map(c => { const lv = levelsOf(d, c.id); const cur = st.inputs.refs[c.id] || lv[0];
      const label = 'Reference, ' + c.label;
      return field(label, `<select data-ref="${esc(c.id)}" data-form-key="reference-${esc(c.id)}" aria-label="${esc(label)}">${options(lv.map(l => [l, l]), cur)}</select>`);
    }).join('') + units.map(c => { const label = 'Per, ' + c.label;
      return `<label class="field"><span>${esc(label)}</span><input data-per="${esc(c.id)}" data-form-key="per-${esc(c.id)}" inputmode="decimal" autocomplete="off" value="${esc(st.inputs.per[c.id] ?? 1)}" aria-label="${esc(label)}"></label>`;
    }).join('');
  };
  const optionHtml = o => o.number
    ? `<label class="field"><span>${esc(o.label)}</span><input data-opt="${o.key}" data-form-key="option-${o.key}" inputmode="decimal" autocomplete="off" value="${esc(st.options[o.key] ?? o.default ?? '')}" aria-label="${esc(o.label)}"></label>`
    : `<label class="field"><span>${esc(o.label)}</span><select data-opt="${o.key}" data-form-key="option-${o.key}" aria-label="${esc(o.label)}">${o.choices.map(([k, l]) => `<option value="${esc(k)}"${(st.options[o.key] ?? o.choices[0][0]) === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;

  el.innerHTML = `<div class="ds-analysis">
    <section class="da-setup" aria-labelledby="da-setup-title"><h2 id="da-setup-title">Analysis setup</h2>
      <div class="an-settings da-fields">${sourceField}
        <label class="field"><span>Method</span><select id="da-kind" aria-label="Method">${groups.map(g => `<optgroup label="${esc(g)}">${ANALYSES.filter(a => a.group === g).map(a => `<option value="${a.kind}"${a.kind === st.kind ? ' selected' : ''}>${esc(a.label)}</option>`).join('')}</optgroup>`).join('')}${advancedMethods.length ? `<optgroup label="Advanced models">${advancedMethods.map(m => `<option value="advanced:${esc(m.id)}">${esc(m.label)}</option>`).join('')}</optgroup>` : ''}</select></label>
        ${spec.inputs.filter(i => !i.multi && visibleInput(i)).map(inputHtml).join('')}
        ${(spec.options || []).filter(visibleOption).map(optionHtml).join('')}
        ${refHtml()}
      </div>${spec.inputs.filter(i => i.multi && visibleInput(i)).map(inputHtml).join('')}
      ${prediction ? '<p class="meta" data-ui-help>Keep each participant or site within one split.</p>' : ''}
      ${uiBar({ kind: 'foot', label: 'Run analysis', id: 'da-setup-foot', actions: [{ id: 'da-run', label: 'Run analysis', icon: 'run', role: 'primary' }] })}</section>
    <div id="da-out" role="region" aria-label="Analysis result"></div>
    ${kept.length ? `<div class="panel">${uiBar({ kind: 'head', label: 'Kept', id: 'da-kept-head', lead: { title: 'Kept' }, status: { text: String(kept.length), ch: 6 } })}
      <div class="panel-body tight">${uiList({ id: 'da-kept', label: 'Kept analyses', rows: keptPage.map(a => { const name = a.result.title || a.kind, note = a.result.sentence ? a.result.sentence.slice(0, 90) + (a.result.sentence.length > 90 ? '…' : '') : '';
        return uiRow({ cls: a.id === st.savedId ? 'sel' : '', main: { html: esc(name), detail: [esc(note), esc(day(a.at)), sentenceLabel(isStale(a) ? 'stale' : a.frozenData && a.implementation ? 'current' : 'untracked')], wrap: true },
          end: uiRowEnd({ primary: { id: `da-open-${a.id}`, label: 'Open', attrs: { 'data-open': a.id, 'aria-label': `Open ${name}` } }, more: { label: `More for ${name}`, attrs: { 'data-kept-more': a.id } } }) }); }) })}${pagers.get('kept')?.bar || ''}</div></div>` : ''}
  </div>`;

  const redraw = () => rerenderForm(el, { rerender: () => renderAnalyse(el, d, hooks) });
  for (const [key, { id }] of pagers) wirePager(el, id, next => { st.pages[key] = next; renderAnalyse(el, d, hooks); });
  // the handlers change the analysis after they invalidate: `changed` is told once they have
  const invalidate = () => { Object.assign(st, { result: null, run: null, savedId: null, error: null, pending: false, token: (st.token || 0) + 1 }); showResult(el, d, st, hooks); if (changed) queueMicrotask(changed); };
  const source = el.querySelector('[data-stat-source]');
  if (source) source.onchange = e => onSource(e.target.value);
  el.querySelector('#da-kind').onchange = e => {
    if (e.target.value.startsWith('advanced:')) return onAdvanced(e.target.value.slice(9));
    const next = analysisOf(e.target.value);
    // keep the columns that still fit the new analysis's inputs
    const inputs = {};
    for (const i of next.inputs) { const v = st.inputs[i.key]; if (v && !i.levelOf && (i.multi ? Array.isArray(v) : typeof v === 'string')) inputs[i.key] = v; }
    invalidate(); Object.assign(st, { kind: next.kind, inputs, options: {} });
    redraw();
  };
  el.querySelectorAll('select[data-in]').forEach(s => s.onchange = () => { invalidate(); st.inputs[s.dataset.in] = s.value || null; if (spec.inputs.some(i => i.levelOf === s.dataset.in) || spec.inputs.some(i => i.multi)) redraw(); });
  for (const [key, cols] of pickCols) wireColumnChoice(el, `da-pick-${key}`, { title: spec.inputs.find(i => i.key === key)?.label || 'Variables', columns: cols,
    chosen: () => st.inputs[key] || [], onChange: ids => { invalidate(); st.inputs[key] = ids; redraw(); } });
  el.querySelectorAll('[data-multi]').forEach(cb => cb.onchange = () => {
    invalidate(); const k = cb.dataset.multi, set = new Set(st.inputs[k] || []);
    cb.checked ? set.add(cb.value) : set.delete(cb.value);
    st.inputs[k] = [...set];
    reflectSelection(k);
    if (REF_KINDS.includes(st.kind)) redraw();
  });
  const reflectSelection = key => {
    const boxes=[...el.querySelectorAll('[data-multi]')].filter(cb=>cb.dataset.multi===key),chosen=new Set(st.inputs[key]||[]);
    boxes.forEach(cb=>{cb.checked=chosen.has(cb.value);});
    const count=el.querySelector(`#da-count-${key}`);
    const total = choices.get(key).size;
    if(count)count.textContent=`${chosen.size} of ${total} selected`;
    el.querySelectorAll('[data-choose-variables]').forEach(button=>{if(button.dataset.chooseVariables===key)button.disabled=button.dataset.choice==='all'?chosen.size===total:chosen.size===0;});
  };
  el.querySelectorAll('[data-choose-variables]').forEach(button=>button.onclick=()=>{
    const key=button.dataset.chooseVariables;
    invalidate();st.inputs[key]=button.dataset.choice==='all'?[...choices.get(key)]:[];
    reflectSelection(key);
    if(REF_KINDS.includes(st.kind))redraw();
  });
  // Find narrows the variable list in place: nothing is re-drawn, so the scroll and the boxes' focus stay
  for (const key of choices.keys()) {
    const find = el.querySelector(`#da-q-${key}`), list = find?.closest('.da-variables')?.querySelector('.da-variable-list');
    if (!find || !list) continue;
    const apply = () => {
      const q = fold(find.value.trim());
      (st.find ||= {})[key] = find.value;
      list.querySelectorAll('[data-find]').forEach(o => { o.hidden = !!q && !o.dataset.find.includes(q) && !fold(o.closest('.da-variable-group')?.getAttribute('aria-label')).includes(q); });
      list.querySelectorAll('.da-variable-group').forEach(g => { g.hidden = ![...g.querySelectorAll('[data-find]')].some(o => !o.hidden); });
    };
    find.addEventListener('input', apply);
    if (find.value) apply();
  }
  el.querySelectorAll('[data-ref]').forEach(s => s.onchange = () => { invalidate(); st.inputs.refs = { ...(st.inputs.refs || {}), [s.dataset.ref]: s.value }; });
  el.querySelectorAll('[data-per]').forEach(x => x.onchange = () => { invalidate(); st.inputs.per = { ...(st.inputs.per || {}), [x.dataset.per]: Number(x.value) || x.value }; });
  el.querySelectorAll('[data-opt]').forEach(x => x.onchange = () => {
    invalidate(); st.options[x.dataset.opt] = x.value;
    if (prediction && x.dataset.opt === 'split') {
      if (x.value === 'random') { for (const key of ['partition', 'development', 'validation']) delete st.inputs[key]; st.options.evaluation = 'held-out'; }
      redraw();
    }
  });
  el.querySelector('#da-run').onclick = async () => {
    el.querySelectorAll('[data-opt]').forEach(x => { st.options[x.dataset.opt] = x.value; });
    el.querySelectorAll('[data-per]').forEach(x => { st.inputs.per = { ...(st.inputs.per || {}), [x.dataset.per]: Number(x.value) || x.value }; });
    for (const o of spec.options || []) if (!o.number && st.options[o.key] == null) st.options[o.key] = o.choices[0][0];
    invalidate();
    const token = st.token, run = { data: structuredClone(d), kind: st.kind, inputs: structuredClone(st.inputs), options: structuredClone(st.options), engine: null };
    st.pending = true; showResult(el, d, st, hooks);
    try {
      const result = runAnalysis(run.data, run.kind, run.inputs, run.options);
      // Source packaging is required for an exact executable export, but a
      // unavailable pack must not prevent the researcher computing statistics.
      let replayNotice = null;
      try { run.engine = await loadReplayEngine(); } catch { replayNotice = 'The replay source pack is unavailable. This result can be kept with frozen inputs; rebuild the app and rerun for a self-contained executable export.'; }
      if (st.token !== token) return;
      st.run = run; st.result = result; st.replayNotice = replayNotice; st.error = null;
    } catch (err) { if (st.token !== token) return; st.result = null; st.error = String(err.message || err); }
    st.pending = false;
    showResult(el, d, st, hooks);
  };
  el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => {
    const a = kept.find(x => x.id === b.dataset.open); if (!a) return;
    showKeptAnalysis(a, d);
    if (changed) queueMicrotask(changed);
    redraw();
  });
  el.querySelectorAll('[data-kept-more]').forEach(b => b.onclick = () => showMenu(b, [{ label: 'Remove analysis', icon: 'trash', danger: true, run: async () => {
    const id = b.dataset.keptMore;
    const point = undoPoint();
    removeAnalysis(id); if (st.savedId === id) st.savedId = null; redraw();
    offerUndo(point, 'Removed the kept analysis', () => redraw());
  } }], { align: 'end' }));
  showResult(el, d, st, hooks);
}

function showResult(el, d, st, hooks) {
  const out = el.querySelector('#da-out'); if (!out) return;
  const button = el.querySelector('#da-run'); if (button) button.disabled = Boolean(st.pending);
  if (st.pending) { out.innerHTML = '<p class="meta spaced" role="status">Keeping the analysis source for replay…</p>'; return; }
  if (st.error) { out.innerHTML = `<div class="note spaced" role="alert">${esc(st.error)}</div>`; return; }
  const r = st.result;
  if (!r) { out.innerHTML = ''; return; }
  const saved = st.savedId ? savedFor(d.id).find(a => a.id === st.savedId) : null;
  const stale = saved && isStale(saved);
  const styles = addonJournalStyles(), kind = r.plot ? 'chart' : 'table';
  // the patients the result read, and a group's own: a kept result reads its frozen rows, a new one the table as it is
  const sources = d.id === PATIENT_SOURCE && hooks.go ? resultSources(saved?.frozenData
    ? { data: saved.frozenData, kind: st.kind, inputs: st.inputs, result: r, population: saved.population, stale }
    : { data: d, kind: st.kind, inputs: st.inputs, result: r }) : null;
  const showPatients = (ids, label) => openPatientsUsed(hooks.go, ids, label);
  out.innerHTML = `<div class="panel">${uiBar({ kind: 'head', label: 'Result', id: 'da-result-head', lead: { title: r.title }, message: { id: 'da-meta', text: `n ${r.n?.used ?? '—'}${r.n?.dropped ? `, ${r.n.dropped} left out` : ''}${saved ? `, kept ${day(saved.at)}` : ''}${stale ? ', data changed since' : ''}` },
      actions: [...(saved ? [] : [{ id: 'da-keep', label: d.transient ? 'Keep result and rows' : 'Keep', icon: 'check' }]), ...(r.sentence ? [{ id: 'da-copy', label: 'Copy sentence', icon: 'copy' }] : []), { id: 'da-download', label: 'Download', icon: 'download', menu: true }] })}
    ${printSettings(st.appearance, styles, kind, st.printOpen)}
    <div id="da-result-tables"${tableStyle(st.appearance)}></div>
    <div class="panel-body">${r.sentence ? `<p>${esc(r.sentence)}</p>` : ''}<p class="meta da-method">${esc(r.method)}</p>${sources ? `<p>${uiLink({ label: `Show the ${plural(sources.used.length, 'patient')} used`, icon: 'open', attrs: { 'data-da-used': '' } })}</p>` : ''}
      ${(r.warnings || []).map(w => `<div class="note spaced">${esc(w)}</div>`).join('')}</div></div>
    ${st.replayNotice ? `<p class="note spaced">${esc(st.replayNotice)}</p>` : ''}
    ${r.plot ? figurePanel({ title: esc(r.plot.title || 'Figure'), id: 'da-fig' }) : ''}`;
  mountResultTables(out.querySelector('#da-result-tables'), r, { id: `da-result-${get().project?.id || ''}-${st.savedId || d.id}`, sources, onSources: sources ? showPatients : null, say: hooks.say });
  const used = out.querySelector('[data-da-used]');
  if (used) used.onclick = () => showPatients(sources.used, r.title || 'Result');
  wirePrintSettings(out, st.appearance, styles, kind, appearance => {
    st.appearance = appearance; st.printOpen = true;
    showResult(el, d, st, hooks);
  });
  if (r.plot) {
    const tokens = st.appearance ? printTokens(printProfile(st.appearance)) : null;
    const draw = medium => {
      const svg = analysisSvg(r.plot, { style: tokens || figureTokens(null, { medium }), width: tokens?.width.single });
      return tokens ? publicationSvg(svg, st.appearance, tokens, st.appearance.width) : svg;
    };
    const svg = draw('screen');
    if (svg) showFigure(out, 'da-fig', svg, fileName(r.plot.title), { exportSvg: () => draw('export') });
  }
  out.querySelector('#da-keep')?.addEventListener('click', () => {
    if (!st.run) return;
    const run = st.run, entry = analysisEntry(run.data, run.kind, run.inputs, run.options, r, new Date().toISOString(), run.engine);
    entry.appearance = st.appearance; st.savedId = keepAnalysis(entry, run.data); renderAnalyse(el, d, hooks);
  });
  out.querySelector('#da-copy')?.addEventListener('click', async () => { const ok = await copyText(r.sentence); const m = out.querySelector('#da-meta'); if (m) m.textContent = ok ? 'Sentence copied' : 'Could not copy the sentence'; });
  const stem = fileName(`${d.name}-${r.title}`);
  wireDownload(out.querySelector('#da-download'), () => [
    { label: 'CSV', icon: 'table', run: () => saveFile(new Blob([resultCsv(r)], { type: 'text/csv' }), `${stem}.csv`, 'text/csv') },
    { label: 'Excel', icon: 'table', run: async () => saveFile(await analysisXlsx(r, d.name, st.appearance), `${stem}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') },
    { label: 'Word', icon: 'file', run: async () => saveFile(await analysisDocx(r, d.name, st.appearance), `${stem}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') }]);
}
