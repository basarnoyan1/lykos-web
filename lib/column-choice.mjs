// Choosing several patient-data columns (covariates, predictors, variables) without a wall of checkboxes (owner, 4 Dec 2026: "how
// crowded the pages are usually", Time to event showed some sixty "Adjust the hazard ratio for" boxes, every column of the table).
// Two parts: which columns an analysis may offer at all (`analysisColumn`), and one field that names the chosen columns and opens a
// searchable list to change them (`columnChoice` + `wireColumnChoice`, built on the shared pickerDialog).
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_dialog$pickerDialog as pickerDialog } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { isIdentifier } from './describe.mjs';
import { lib_search_ranking$hasText as hasText } from "../boot.mjs";

const text = v => { const t = String(v ?? '').trim(); return t ? t : null; };

// What the setup offers: a column a pick list or Table 1's default may hold. Not an identifier, not free text (a text column its name marks
// "not for analysis", or one whose filled values are mostly distinct: the paper's wording kept beside its coded column), and not a short code
// whose values pair one to one with a readable twin over the same rows (Follow-up code PF/R/RF/TD beside Outcome). A saved analysis that
// names another column still runs: this decides what is offered, not what fits (fitsRole).
const NOT_FOR_ANALYSIS = /\bnot for analysis\b/i;
// the unit a measurement was written in ("Preop size: unit") describes another column; it is never itself analyzed
const UNIT_OF = /(^|:\s*)units?$/i;
const offeredCache = new WeakMap();
const codeLike = vs => vs.every(v => v.length <= 4 && /^[\p{Lu}\d+\-/]+$/u.test(v));
export function offeredColumns(d) {
  if (offeredCache.has(d)) return offeredCache.get(d);
  const values = new Map(d.columns.map(c => [c.id, d.rows.map(r => text(r[c.id]))]));
  const freeText = c => {
    if (c.type !== 'text') return false;
    if (NOT_FOR_ANALYSIS.test(c.label || '')) return true;
    const filled = values.get(c.id).filter(v => v != null);
    return filled.length >= 5 && new Set(filled).size / filled.length > 0.5;
  };
  const kept = d.columns.filter(c => !NOT_FOR_ANALYSIS.test(c.label || '') && !UNIT_OF.test((c.label || '').trim()) && !freeText(c) && !isIdentifier(c, d.rows));
  const twins = new Set(), byShape = new Map();
  for (const c of kept) {
    if (c.type !== 'text' && c.type !== 'category') continue;
    const vs = values.get(c.id), lv = new Set(vs.filter(v => v != null));
    if (lv.size < 2 || lv.size > 12) continue;
    const key = lv.size + ':' + vs.map(v => v == null ? 0 : 1).join('');
    (byShape.get(key) || byShape.set(key, []).get(key)).push({ c, vs, lv: [...lv] });
  }
  for (const group of byShape.values()) for (const a of group) for (const b of group) {
    if (a === b || twins.has(a.c.id) || !codeLike(a.lv) || codeLike(b.lv) || a.lv.some(v => b.lv.includes(v))) continue;
    const map = new Map(); let pairs = true;
    for (let i = 0; i < a.vs.length && pairs; i++) if (a.vs[i] != null) { const was = map.get(a.vs[i]); if (was == null) map.set(a.vs[i], b.vs[i]); else pairs = was === b.vs[i]; }
    if (pairs && new Set(map.values()).size === map.size) twins.add(a.c.id);
  }
  const out = new Set(kept.filter(c => !twins.has(c.id)).map(c => c.id));
  offeredCache.set(d, out);
  return out;
}

// a patient table (columns with `name`) seen as a dataset (columns with `label`), once per pair of arrays, so offeredColumns' cache holds
const asDataset = new WeakMap();
const datasetOf = (cols, rows) => {
  let byRows = asDataset.get(cols); if (!byRows) asDataset.set(cols, byRows = new WeakMap());
  let d = byRows.get(rows);
  if (!d) byRows.set(rows, d = { columns: cols.map(c => c.label ? c : { ...c, label: c.name || c.id }), rows });
  return d;
};

/** The ids offeredColumns allows in a patient table (`cols` with `name`) or a dataset's columns: for a summary table, which keeps one-value columns. */
export const offeredIn = (cols, rows) => offeredColumns(datasetOf(cols, rows));

/**
 * True when column `c` of a table can be a variable of an analysis: offeredColumns allows it (no identifier, no free text, no code beside
 * its readable twin), it is not the patient's name or the time and event themselves, and it holds more than one value. `cols` is the whole
 * column list (the twin rule compares columns). What is offered changes, never what was chosen: callers keep a stored choice this leaves out.
 */
export function analysisColumn(c, rows = [], cols = null) {
  if (!c || c.id === 'label' || ['time', 'event'].includes(c.role) || c.analysis === false) return false;
  if (!offeredColumns(datasetOf(cols || [c], rows)).has(c.id)) return false;
  return new Set(rows.map(r => text(r[c.id])).filter(v => v != null)).size >= 2;
}

const SHOWN = 300;
const nameOf = c => c.name || c.label || c.id;
const namesOf = (columns, chosen) => chosen.map(id => { const c = columns.find(x => x.id === id); return c ? nameOf(c) : id; });

/**
 * One field for a set of columns: its label, the chosen names on one line ("None" when empty) and a Choose button. `columns` are the
 * offered columns ({ id, name }); `chosen` the ids picked, kept in their order even when one is no longer offered.
 */
export function columnChoice({ id, label, columns, chosen = [], none = 'None' }) {
  const names = namesOf(columns, chosen);
  return `<div class="field ui-field col-choice an-wide" data-col-choice="${esc(id)}"><span id="${esc(id)}-label">${esc(label)}</span>
    <button type="button" class="col-choice-btn" aria-labelledby="${esc(id)}-label ${esc(id)}-value" title="${esc(names.join(', ') || none)}"><span id="${esc(id)}-value" class="col-choice-value${names.length ? '' : ' meta'}">${esc(names.join(', ') || none)}</span><span class="col-choice-count meta">${names.length ? names.length : ''}</span></button></div>`;
}

/**
 * Opens the searchable list behind a columnChoice field when it is pressed, and calls `onChange(ids)` when the person presses Apply with
 * a different set. A chosen column that is no longer offered stays listed, checked, at the top, so it can be seen and removed.
 */
export function wireColumnChoice(root, id, { title, columns, chosen, onChange }) {
  const btn = root.querySelector(`[data-col-choice="${id}"] .col-choice-btn`);
  if (!btn) return;
  btn.onclick = async () => {
    const start = [...chosen()], picked = new Set(start);
    const gone = start.filter(x => !columns.some(c => c.id === x)).map(x => ({ id: x, name: `${x} (not offered)` }));
    const named = columns.map(c => ({ id: c.id, name: nameOf(c) }));
    const all = [...gone, ...named.filter(c => picked.has(c.id)), ...named.filter(c => !picked.has(c.id))];
    const result = await pickerDialog({ id: `col-choice-${id}`, title, search: 'Search columns', confirm: 'Apply', body: uiBar({ kind: 'tools', label: 'Selection', id: `col-choice-${id}-bar`, status: { id: `col-choice-${id}-count`, text: '', ch: 14 },
      actions: [{ id: `col-choice-${id}-all`, label: 'Select all', role: 'quiet', attrs: { 'data-col-all': '' } }, { id: `col-choice-${id}-none`, label: 'Clear', role: 'quiet', attrs: { 'data-col-none': '' } }] }), onMount: (d, close) => {
      const list = d.querySelector('.ask-picker-list'), input = d.querySelector('input[type=search]'), status = d.querySelector(`#col-choice-${id}-count`);
      list.setAttribute('role', 'group'); list.setAttribute('aria-label', title);
      const matching = () => { const q = input.value.trim().toLowerCase(); return all.filter(c => !q || hasText(c.name, q)); };
      const say = () => { status.textContent = picked.size ? `${picked.size} chosen` : 'None chosen'; };
      // Select all and Clear act on what the search shows (the whole list when it is empty)
      d.querySelector('[data-col-all]')?.addEventListener('click', () => { matching().forEach(c => picked.add(c.id)); draw(); say(); });
      d.querySelector('[data-col-none]')?.addEventListener('click', () => { matching().forEach(c => picked.delete(c.id)); draw(); say(); });
      const draw = () => {
        const rows = matching();
        // at most SHOWN rows are drawn (a dataset of 30,000 columns opens at once); the rest are a search away
        list.innerHTML = rows.length ? rows.slice(0, SHOWN).map(c => `<label class="cr-check col-choice-item"><input type="checkbox" data-pick="${esc(c.id)}"${picked.has(c.id) ? ' checked' : ''}><span>${esc(c.name)}</span></label>`).join('')
          + (rows.length > SHOWN ? `<p class="meta">${rows.length - SHOWN} more: search to find them</p>` : '')
          : '<p class="meta">No column matches</p>';
      };
      list.addEventListener('change', e => { const x = e.target.closest('[data-pick]'); if (!x) return; x.checked ? picked.add(x.dataset.pick) : picked.delete(x.dataset.pick); say(); });
      input.addEventListener('input', () => { draw(); say(); });
      d.querySelector('[type=submit]')?.addEventListener('click', e => { e.preventDefault(); close([...start.filter(x => picked.has(x)), ...all.map(c => c.id).filter(x => picked.has(x) && !start.includes(x))]); });
      draw(); say();
    } });
    if (!result) return;
    if (result.length === start.length && result.every((x, i) => x === start[i])) return;
    onChange(result);
  };
}
