// The values behind a count on Extraction › Overview's Progress (5 Dec 2026, owner: "it is hard to find which ones had the errors"): each
// count of patient or study values by the checker's status opens a list of exactly the values counted, from the same count
// (lib/patient-proof.mjs patientProofTotals collect, lib/proof-state.mjs openValues items). A row names the patient or study and opens its
// cell; under it, labeled parts: the field and its stored value, the cell's quote with its page, and what the checker found, each from typed
// data (a label, a field name, a value, the evidence's quote, the kernel's finding read by its kind). Nothing is glued into a sentence and
// nothing says the same thing twice (owner, 5 Dec 2026: the first list "does not make much sense").
import { lib_dialog$pickerDialog as pickerDialog } from "../boot.mjs";
import { lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { CELL_STATUS, OPEN_ORDER } from '../lib/patient-proof.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_dates$num as num } from "../boot.mjs";

/** The study statuses as Progress names them (views/extraction-hub.mjs), worst first. */
export const STUDY_STATUS = Object.freeze({ contradicted: 'The paper gives another value', error: 'In error', stale: 'Changed since proof', unproven: 'Not proven' });
const STUDY_ORDER = Object.keys(STUDY_STATUS);
const SIZE = 25;

/** A patient's label as tables write it: "Brat 1998 - case 2", never a middle dot or a comma before the case. */
export const patientLabel = label => String(label || '').replace(/\s*[·,]\s*case\s+/i, ' - case ');
const first = t => (t ? t[0].toUpperCase() + t.slice(1) : '');

/** What a list is called: its table and its status ('open' is every status left). */
export function listTitle(table, status) {
  const what = table === 'patient' ? 'Patient values' : 'Study values';
  if (status === 'open') return `${what} left`;
  const name = table === 'patient' ? CELL_STATUS[status]?.label : STUDY_STATUS[status];
  return `${what}: ${String(name || status).toLowerCase()}`;
}

/**
 * What the checker found, from its finding: the kernel writes "<measure> <value>: <what>" (lib/proof/kernel.mjs), and the measure and
 * value are the row's own field and stored value, so only <what> is kept, read by its kind. `{ label, text }`: the part's name and its
 * words (two parts for another value: where it is and where the stored one is); null when the finding says nothing. The paper's other value is named as such, so "the paper gives
 * another value" reads as the paper disagreeing with itself, not as the stored value being wrong (owner, 5 Dec 2026, Yang 2020 case 3).
 */
export function findingPart(why, value, field = '', status = '') {
  const v = String(value ?? ''), w = String(why || '').trim().replace(/^.{0,40}?\s-?[\d.,]+[a-z]*:\s+/i, '');
  if (!w) return null;   // a cell not checked has no quote, which its Quote part says
  let m;
  // "(abstract p. 1 vs results p. 2)": the other value's place, then where the checker found the stored one (kernel.mjs, contradiction)
  if ((m = /^the paper also gives (.+?) for .+? \((.+?) p\. (\d+) vs (.+?) p\. (\d+)\)$/i.exec(w))) return [{ label: 'Also in the paper', text: `${m[1]} (${m[2]}, p. ${m[3]})` }, { label: `${v} found at`, text: `${first(m[4])}, p. ${m[5]}` }];
  if ((m = /^the paper also gives (.+)$/i.exec(w))) return { label: 'Also in the paper', text: first(m[1]) };
  if (/^not in the paper$/i.test(w)) return { label: 'Checker', text: `${v} is not printed in the paper` };
  if ((m = /^the number is in the paper, but not next to (.+)$/i.exec(w))) return { label: 'Checker', text: `${v} is in the paper, but not beside ${m[1] === 'the measure' ? (field ? `"${field}"` : 'the field\'s words') : `"${m[1]}"`}` };
  if ((m = /^found only in a passage about another study \(p\. (\d+)\)$/i.exec(w))) return { label: 'Checker', text: `${v} is in the paper only in a passage about another study (p. ${m[1]})` };
  if ((m = /^found only in the references \(p\. (\d+)\)$/i.exec(w))) return { label: 'Checker', text: `${v} is in the paper only in the references (p. ${m[1]})` };
  if ((m = /^found only in the header \(p\. (\d+)\)$/i.exec(w))) return { label: 'Checker', text: `${v} is in the paper only in a page header (p. ${m[1]})` };
  if ((m = /^the recorded quote shows\s(.+?), but not as\s(.+)$/i.exec(w))) return { label: 'Checker', text: `The quote holds ${m[1]}, but not as ${m[2]}` };
  if (/^the recorded quote is not in the full text$/i.test(w)) return { label: 'Checker', text: 'The quote is not in this paper\'s text' };
  if (/^the recorded quote is only in the references$/i.test(w)) return { label: 'Checker', text: 'The quote is only in the references' };
  return { label: 'Checker', text: first(w) };
}

/** One item: `pick` the cell it opens ([id, column or key]), `title` the patient or study, `parts` its labeled lines. */
function item({ id, at, title, field, stored, ev, why, status, open }) {
  // a quote from another paper (one patient in two reports) names that paper
  const quote = String(ev?.quote || '').replace(/\s+/g, ' ').trim(), page = Number(ev?.page) || 0, from = ev?.from ? `, ${ev.from}` : '';
  const statusName = open ? (CELL_STATUS[status]?.label || STUDY_STATUS[status] || '') : '';
  const parts = [{ label: field, text: stored, strong: true },
    statusName && { label: 'Status', text: statusName },
    { label: `Quote${from}${page ? `, p. ${page}` : ''}`, text: quote ? `“${quote}”` : 'None recorded' },
    findingPart(why, stored, field, status)].flat().filter(Boolean);
  return { pick: [String(id), String(at)], title, page, parts, search: [title, ...parts.map(p => `${p.label} ${p.text}`)].join(' ').toLocaleLowerCase() };
}

/**
 * The patient cells of `status` ('open': every open status) as list items, worst first then by patient: `totals` is
 * projectPatientProofTotals(state, s, { collect }), `rows`/`columns` the patient rows and declared columns, for labels and field names, and
 * `evidenceOf(row, column)` the cell's first quoted evidence ({ quote, page, from: another paper's label }) or null.
 */
export function patientItems(totals, rows, columns, status, evidenceOf = () => null) {
  const byRow = new Map((rows || []).map(r => [String(r.id), r])), byCol = new Map((columns || []).map(c => [c.id, c]));
  const open = status === 'open';
  return (totals?.items || []).map(it => {
    const r = byRow.get(it.row), field = byCol.get(it.column)?.name || byCol.get(it.column)?.label || it.column;
    return { ...item({ id: it.row, at: it.column, title: patientLabel(r?.label || it.row), field, stored: it.value, ev: evidenceOf(it.row, it.column, it.study), why: it.why, status: it.status, open }),
      rank: OPEN_ORDER.indexOf(it.status) };
  }).sort((a, z) => (open ? a.rank - z.rank : 0) || a.title.localeCompare(z.title, 'en', { numeric: true }));
}

/** The study values of `status` ('open': all) as list items from openValues' rows; `columns` names a value key's field; `evidenceOf(study, column id)`. */
export function studyItems(proof, columns, valueKey, status, evidenceOf = () => null) {
  const byKey = new Map((columns || []).map(c => [valueKey(c.id), c])), out = [], open = status === 'open';
  for (const row of proof?.rows || []) for (const it of row.items || []) {
    if (!open && it.status !== status) continue;
    const base = it.key.split(/[~@]/, 1)[0], c = byKey.get(base), tail = it.key.slice(base.length);
    const field = `${c?.label || c?.name || base}${tail ? ` (${tail.replace(/^[~@]/, '').replace(/[~@]/g, ', ')})` : ''}`;
    out.push({ ...item({ id: row.id, at: it.key, title: String(row.label || row.id), field, stored: it.value, ev: c && !tail ? evidenceOf(row.id, c.id) : null, why: it.why, status: it.status, open }),
      rank: STUDY_ORDER.indexOf(it.status) });
  }
  return out.sort((a, z) => (open ? a.rank - z.rank : 0) || a.title.localeCompare(z.title, 'en', { numeric: true }));
}

/** The list's rows: the patient or study is the row's button (it opens the cell), its parts a grid of label and words under it. */
// a row's button carries its place in `items` (`at`, the first of the page): an id joined into an attribute would need a separator no id holds
export const listRows = (items, label, at = 0) => uiList({ id: 'ext-open-values-list', label, rows: items.map((it, i) => uiRow({ main: {
  html: `<button type="button" class="tk-text ext-ov-open" data-pick="${at + i}" title="${esc(`Open ${it.title}${it.page ? ` at p. ${it.page}` : ''}`)}">${esc(it.title)}${icon('chevron-right', { size: 14 })}</button>`,
  detail: [`<span class="ext-ov-parts">${it.parts.map(p => `<span class="ext-ov-k">${esc(p.label)}</span><span class="ext-ov-v${p.strong ? ' ext-ov-stored' : ''}">${esc(p.text)}</span>`).join('')}</span>`],
  wrap: true } })) });

/** Opens the list; resolves to the picked item's [id, column or key], or null. A list is looked at, so its foot is Close. */
export async function openValueList({ title, items }) {
  const v = await pickerDialog({ id: 'ext-open-values', title, detail: `${num(items.length)} ${items.length === 1 ? 'value' : 'values'}`, cancel: 'Close',
    search: 'Search patients, studies, fields, values or quotes', onMount(dialog, close) {
      const input = dialog.querySelector('[type=search]'), list = dialog.querySelector('.ask-picker-list');
      const pages = document.createElement('div'); list.after(pages);
      const draw = (page = 1) => {
        const terms = input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
        const matched = items.filter(c => terms.every(t => c.search.includes(t)));
        const result = pageOf(matched, page, SIZE);
        list.innerHTML = result.items.length ? listRows(result.items, title, (result.page - 1) * SIZE) : '<p class="meta" role="status">No matching values</p>';
        pages.innerHTML = pager({ id: 'ext-open-values-pages', page: result.page, pages: result.pages, total: matched.length, size: SIZE, label: 'values' });
        list.scrollTop = 0;
        list.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => close(matched[Number(b.dataset.pick)]?.pick || null));
        wirePager(pages, 'ext-open-values-pages', next => draw(next));
      };
      input.oninput = () => draw();
      draw();
    } });
  return Array.isArray(v) ? v : null;
}
