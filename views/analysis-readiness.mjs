// Analysis readiness (DIALOGS #11, §4.1): a check of the analysis a page has already configured (Datasets > Analyse, the patient
// table there, Advanced analysis), never a second form. The page's head offers Check readiness and shows the verdict as its status;
// the inspector's Details section "Readiness" lists the issues, the declared design, the assumptions and the SAP comparison, and
// holds the one act, Propose frozen analysis. The report lives here per page (sections are redrawn on every paint) and is dropped
// when the page's inputs or the project's source data change, so a stale report is never proposed.
import { store$get as get, store$projectGeneration as projectGeneration } from "../boot.mjs";
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_ui_components$sentenceLabel as sentenceLabel, lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { lib_dates$plural as plural, lib_dates$day as day } from "../boot.mjs";
import { lib_ui_actions$inspectorActions as inspectorActions } from "../boot.mjs";
import { analysisReadiness, proposeAnalysis } from '../lib/research-copilot.mjs';
import { lib_research_ledger$proposalSourceSnapshot as proposalSourceSnapshot } from "../boot.mjs";

// a number as a reader reads it: four significant figures, a p under 0.001 as <0.001 only where the field names a p
const num = (v, key = '') => (/(^|[^a-z])p$|pval|^p[A-Z_]|P$/.test(key) && v >= 0 && v < 0.001 ? '<0.001' : Number.isInteger(v) ? v.toLocaleString('en') : String(Number(v.toPrecision(4))));
const scalar = (value, key = '') => value == null ? 'Not available' : typeof value === 'boolean' ? value ? 'Yes' : 'No'
  : typeof value === 'number' && Number.isFinite(value) ? num(value, key)
  : typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value) ? day(value) : String(value);
const label = k => String(k).replace(/_/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/\s+/).filter(Boolean)
  .map((w, i) => (/^[A-Z0-9]{2,}$/.test(w) ? w : i ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join(' ');
const isScalar = v => v == null || typeof v !== 'object';
/**
 * Human-readable computed fields as one list of names and values (one label column, one value column, however deep the record): a nested
 * field is named by its path ("Km › Median"), a list of plain values is one value ("12, 24, 36"), a list of records says how many. The
 * complete object remains in Export.
 */
export function resultFields(value) {
  if (isScalar(value)) return esc(scalar(value));
  const rows = [];
  const walk = (v, path, key) => {
    if (rows.length > 60) return;
    if (isScalar(v)) { rows.push([path, scalar(v, key)]); return; }
    if (Array.isArray(v)) {
      if (v.every(isScalar)) rows.push([path, v.length > 12 ? `${plural(v.length, 'value', 'values')}, see Export` : v.map(x => scalar(x, key)).join(', ') || 'None']);
      else rows.push([path, `${plural(v.length, 'entry', 'entries')}, see Export`]);
      return;
    }
    const kids = Object.entries(v);
    if (!kids.length) return;
    if (path.split(' › ').length >= 3) { rows.push([path, 'See Export']); return; }
    for (const [k, x] of kids) walk(x, path ? `${path} › ${label(k)}` : label(k), k);
  };
  if (Array.isArray(value)) value.forEach((x, i) => walk(x, String(i + 1), ''));
  else walk(value, '', '');
  const shown = rows.slice(0, 60);
  return `${rows.length > 60 ? '<p class="meta">First 60 fields, see Export</p>' : ''}<dl class="props">${shown.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
}

const DESIGN = [['clustered', 'Clustered observations'], ['repeated', 'Repeated observations'], ['competingRisks', 'Competing events']];
const REPLACED = 'The project was replaced. Check readiness again from its page.';
const SOURCE_CHANGED = 'Source data changed. Check readiness again.';
let generation = null;
const checks = new Map();   // page key -> { design, report, args, source, message, filed }
function entry(key) {
  if (generation !== projectGeneration()) { generation = projectGeneration(); checks.clear(); }
  if (!checks.has(key)) checks.set(key, { design: {}, report: null, args: '', source: '', message: '', filed: false });
  return checks.get(key);
}
const withDesign = (c, args) => ({ ...args, design: { ...c.design } });
/** The report while it still describes what the page shows; a change of the source data drops it and says so. */
function fresh(c, args) {
  if (!c.report) return null;
  if (c.source !== proposalSourceSnapshot(get())) { Object.assign(c, { report: null, filed: false, message: SOURCE_CHANGED }); return null; }
  if (c.args !== JSON.stringify(withDesign(c, args))) { Object.assign(c, { report: null, filed: false, message: '' }); return null; }
  return c.report;
}
const errorsOf = r => r.issues.filter(i => i.severity === 'error').length;

/** The verdict as the page head's status, or null while nothing has been checked (the page keeps its own status). */
export function readinessStatus(key, args) {
  const r = fresh(entry(key), args());
  if (!r) return null;
  return { text: r.ready ? 'Ready for review' : `${plural(errorsOf(r), 'input')} need${errorsOf(r) === 1 ? 's' : ''} attention`, ch: 24 };
}

/** Runs the check on the page's current analysis. Throws when the project was replaced since the page was drawn. */
export function checkReadiness(key, args, drawn = projectGeneration()) {
  if (drawn !== projectGeneration()) throw new Error(REPLACED);
  const c = entry(key), state = get(), a = withDesign(c, args());
  Object.assign(c, { report: analysisReadiness(state, a), args: JSON.stringify(a), source: proposalSourceSnapshot(state), message: '', filed: false });
  return c.report;
}

/** The page head's act. `after` repaints the page (and with it the status and the inspector), and shows Details. */
export function readinessAct(key, args, { after, say }) {
  const drawn = projectGeneration();
  return { id: 'readiness-check', label: 'Check readiness', icon: 'check-square', run: () => {
    try { checkReadiness(key, args, drawn); after(); } catch (error) { say?.(error.message); }
  } };
}

/** The inspector's Details section. `args` reads the page's analysis when it is called, not when the section was drawn. */
export function readinessSection(key, args, ctx) {
  const c = entry(key), r = fresh(c, args()), drawn = projectGeneration();
  const html = `${r?.issues.length ? `<dl class="props" data-readiness-issues>${r.issues.map(i => `<dt>${esc(sentenceLabel(i.severity))}</dt><dd>${esc(i.detail)}</dd>`).join('')}</dl>` : ''}
    <div class="an-settings" role="group" aria-labelledby="readiness-design-label"><span id="readiness-design-label" class="meta">Design</span>${DESIGN.map(([k, l]) => `<label class="cr-check"><input type="checkbox" data-design="${k}"${c.design[k] ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div>
    ${r ? disclosure({ title: 'Assumptions', count: r.assumptions.length, body: `<ul>${r.assumptions.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` }) : ''}
    ${r?.sapCheck?.length ? disclosure({ title: 'SAP comparison', count: r.sapCheck.length, body: resultFields(r.sapCheck) }) : ''}
    <p class="meta" data-readiness-status role="status" aria-live="polite">${esc(c.message)}</p>
    ${inspectorActions({ id: 'readiness-acts', label: 'Readiness actions', actions: [c.filed
      ? { id: 'readiness-review', label: 'Review proposal', attrs: { 'data-readiness-review': '' } }
      : { id: 'readiness-propose', label: 'Propose frozen analysis', role: 'primary', disabled: !r?.ready, attrs: { 'data-readiness-propose': '' } }] })}`;
  return { title: 'Readiness', meta: r ? r.ready ? 'Ready' : plural(errorsOf(r), 'issue') : 'Not checked', html, wire: el => {
    const say = text => { c.message = text; const n = el.querySelector('[data-readiness-status]'); if (n) n.textContent = text; };
    el.querySelectorAll('[data-design]').forEach(box => box.onchange = () => {
      c.design[box.dataset.design] = box.checked;
      if (!c.report) return;
      ctx.rerender(); document.querySelector(`[data-design="${box.dataset.design}"]`)?.focus();
    });
    el.querySelector('[data-readiness-review]')?.addEventListener('click', () => ctx.openProposals?.());
    el.querySelector('[data-readiness-propose]')?.addEventListener('click', e => {
      try {
        if (drawn !== projectGeneration()) throw new Error(REPLACED);
        if (!fresh(c, args())) { e.currentTarget.disabled = true; throw new Error(c.message || SOURCE_CHANGED); }
        proposeAnalysis(get(), withDesign(c, args()));
        Object.assign(c, { filed: true, message: 'Proposal saved for your review' });
        ctx.rerender();
      } catch (error) { say(error.message); }
    });
  } };
}
