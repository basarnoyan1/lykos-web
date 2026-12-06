import { lib_dialog$pickerDialog as pickerDialog, lib_dialog$pickerRows as pickerRows } from "../boot.mjs";
import { lib_paging$pager as pager, lib_paging$wirePager as wirePager, lib_paging$pageOf as pageOf } from "../boot.mjs";
import { lib_picker_fields$recordLabel as labelOf, lib_picker_fields$recordPicker as recordPicker } from "../boot.mjs";

export { recordPicker };

const searchOf = r => [r.id, r.label, r.title, r.doi, r.pmid, r.year, r.journal].join(' ').toLowerCase();
/** Records a picker shows at once: a project's included studies fit on one page (67 in the glioma review), so a pick needs no paging. */
export const RECORD_PAGE = 100;
export function recordPage(records, query, page = 1, size = RECORD_PAGE) {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matched = terms.length ? records.filter(r => terms.every(t => searchOf(r).includes(t))) : records;
  return { ...pageOf(matched, page, size), total: matched.length };
}

export function wireRecordPicker(root, { id, label, records, clearLabel, onSelect, onError, onCancel }) {
  const button = root.querySelector(`[data-record-picker="${id}"]`); if (!button) return;
  button.onclick = async () => {
    try {
    button.parentElement?.querySelector('[data-record-error]')?.remove();
    const items = typeof records === 'function' ? records() : records;
    const selected = root.querySelector(`#${id}`).value;
    const value = await pickerDialog({ id: 'record-picker', title: label, start: clearLabel && selected ? { id: 'record-picker-clear', label: clearLabel, quiet: true } : null, search: 'Search by name, title, year or DOI', onMount: (dialog, close) => {
      const clear = dialog.querySelector('[data-start]');
      if (clear) clear.onclick = () => close('');
      // open on the page that holds the chosen record, scrolled to it
      const at = items.findIndex(r => r.id === selected);
      let page = at < 0 ? 1 : Math.floor(at / RECORD_PAGE) + 1; const query = dialog.querySelector('[type=search]'), host = dialog.querySelector('.ask-picker-list');
      const pages = document.createElement('div'); host.after(pages);   // the pager stays under the list, out of its scroll
      const draw = () => {
        const shown = recordPage(items, query.value, page); page = shown.page;
        // one line a record: its name, then its title (the year is in the name; the DOI is searched, not shown)
        host.innerHTML = pickerRows(shown.items.map(r => ({ value: r.id, title: labelOf(r), detail: r.title !== labelOf(r) ? r.title || '' : '' })),
          { id: 'record-list', label: 'Matching records', selected, line: true, empty: '<p class="meta" role="status">No records match</p>' });
        pages.innerHTML = shown.pages > 1 ? pager({ id: 'record-picker-pages', page, pages: shown.pages, total: shown.total, size: RECORD_PAGE }) : '';
        host.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => close(b.dataset.pick));
        wirePager(pages, 'record-picker-pages', next => { page = next; draw(); host.scrollTop = 0; host.querySelector('[data-pick]')?.focus(); });
      };
      query.oninput = () => { page = 1; draw(); }; draw();
      // after the dialog is laid out (WebKit scrolled nothing while it was opening): the chosen row in the list's middle
      const chosen = host.querySelector('[data-pick][aria-pressed=true]')?.closest('.ui-row');
      if (chosen) requestAnimationFrame(() => { host.scrollTop = chosen.offsetTop - host.offsetTop - (host.clientHeight - chosen.offsetHeight) / 2; });
    } });
    if (value == null || !button.isConnected) { onCancel?.(); return; }
    const latest = typeof records === 'function' ? records() : items;
    const item = latest.find(r => r.id === value); if (!item && !(clearLabel && value === '')) throw new Error('This record is no longer available');
    root.querySelector(`#${id}`).value = value; button.textContent = item ? labelOf(item) : `Choose ${label.toLowerCase()}`; onSelect?.(value);
    } catch (error) {
      if (onError) onError(error);
      else if (button.isConnected) {
        let notice = button.parentElement.querySelector('[data-record-error]');
        if (!notice) { notice = document.createElement('span'); notice.dataset.recordError = ''; notice.className = 'meta'; notice.setAttribute('role', 'alert'); button.after(notice); }
        notice.textContent = String(error.message || error);
      }
    }
  };
}

/** The records dialog on its own, for a caller with no field to hold the choice (a template asking for its paper, a patient row's Change study): the chosen record's id ('' when removed), or null when dismissed. */
export function askRecord(label, { records = [], value = '', clearLabel = '' } = {}) {
  return new Promise(resolve => {
    // `value` and `clearLabel`: the record chosen now and the button that removes it ('' when chosen), as the field's own picker offers
    const host = document.createElement('div'); host.hidden = true; host.innerHTML = recordPicker({ id: 'ask-record', label, records, value });
    document.body.append(host);
    const finish = value => { host.remove(); resolve(value); };
    wireRecordPicker(host, { id: 'ask-record', label, records, ...(clearLabel ? { clearLabel } : {}), onSelect: finish, onCancel: () => finish(null), onError: () => finish(null) });
    host.querySelector('[data-record-picker]').click();
  });
}
