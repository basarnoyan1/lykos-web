// Search the fields of one study, including folded columns and each actual outcome/arm cell.
import { lib_dialog$pickerDialog as pickerDialog, lib_dialog$pickerRows as pickerRows } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { detailCells } from './extraction-arms.mjs';

export function findField(study, model, { label, fieldPreview, selected }) {
  const cells = model.rowsMode ? detailCells(model.st, model.t, study.id, model.gridCols, label)
    : model.gridCols.map(c => ({ id: c.id, label: label(c) }));
  const choices = cells.map(c => ({ value: c.id, title: c.label, detail: fieldPreview(c.id), search: c.label.toLocaleLowerCase() }));
  return pickerDialog({ id: 'ext-find-field', title: 'Go to field', detail: study.label || study.title, search: 'Search fields, outcomes or arms', onMount(dialog, close) {
    const input = dialog.querySelector('[type=search]'), list = dialog.querySelector('.ask-picker-list');
    const pages = document.createElement('div'); list.after(pages);
    const draw = (page = 1) => {
      const terms = input.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
      const matched = choices.filter(c => terms.every(t => /^\d+$/.test(t) ? c.search.match(/\d+/g)?.includes(t) : c.search.includes(t)));
      const phrase = terms.join(' ');
      if (phrase) matched.sort((a, b) => Number(b.search.includes(phrase)) - Number(a.search.includes(phrase)));
      const size = 25;
      const result = pageOf(matched, page, size);
      list.innerHTML = pickerRows(result.items, { id: 'ext-field-results', label: 'Matching fields', selected, empty: '<p class="meta" role="status">No matching fields</p>' });
      pages.innerHTML = pager({ id: 'ext-field-pages', page: result.page, pages: result.pages, total: matched.length, size, label: 'fields' });
      list.scrollTop = 0;
      list.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => close(b.dataset.pick));
      wirePager(pages, 'ext-field-pages', next => draw(next));
    };
    input.oninput = () => draw();
    input.onkeydown = e => {
      if (e.key !== 'ArrowDown' && e.key !== 'Enter') return;
      const first = list.querySelector('[data-pick]');
      if (!first) return;
      e.preventDefault();
      if (e.key === 'Enter') first.click(); else first.focus();
    };
    draw();
  } });
}
