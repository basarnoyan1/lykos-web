// The markup of the date field and the record picker, with no wiring, so ui-actions.mjs can draw them in a bar without importing the
// pickers (which import ui-actions back: docs/Structure_Audit_2026-11.md, step 4b). date-picker.mjs and record-picker.mjs wire them.
// Local calendar dates remain YYYY-MM-DD; no UTC conversion or time-zone shift.
import { esc } from './text.mjs';
import { icon } from './icons.mjs';
import { day } from './dates.mjs';

export function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(0); date.setFullYear(y, m - 1, d); date.setHours(12, 0, 0, 0);
  return y >= 1 && date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}
export const dateValue = date => `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const dateLabel = (value, empty = 'Choose date') => parseDate(value) ? day(value) : empty;
export const dateName = (name, value, empty = 'Choose date') => parseDate(value) ? `${name}: ${dateLabel(value)}` : empty === 'Choose date' ? `${name}: ${empty}` : name;

/** `empty` is what an unset field says ("Start date", "End date"), so two dates in one row tell which is which. */
export function dateField(id, value = '', name = 'Date', empty = 'Choose date') {
  return `<div class="date-field"><input type="hidden" id="${esc(id)}" value="${esc(value)}"><button type="button" class="date-trigger" data-date-for="${esc(id)}"${empty === 'Choose date' ? '' : ` data-empty="${esc(empty)}"`} aria-label="${esc(dateName(name, value, empty))}" aria-haspopup="dialog" aria-expanded="false"><span>${esc(dateLabel(value, empty))}</span>${icon('calendar')}</button></div>`;
}

export const recordLabel = r => String(r.label || r.title || r.id);

/** `text` is what the button says in place of the record's name (the patient table names the patient; the record is its tooltip). */
export function recordPicker({ id, label, value = '', records = [], text = '' }) {
  const selected = records.find(r => r.id === value);
  const name = selected ? recordLabel(selected) : `Choose ${label.toLowerCase()}`;
  return `<span class="record-picker"><input type="hidden" id="${esc(id)}" value="${esc(selected ? value : '')}"><button type="button" data-record-picker="${esc(id)}" aria-haspopup="dialog" aria-label="${esc(label)}"${text ? ` title="${esc(!selected ? name : selected.label || selected.title ? `Study: ${name}` : `Study: ${name}, not a record of this project`)}"` : ''}>${esc(text || name)}</button></span>`;
}
