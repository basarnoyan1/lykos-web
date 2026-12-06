// Link a checklist item to an exact manuscript passage while preserving manually entered page or section references.
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_dialog$pickerDialog as pickerDialog, lib_dialog$pickerRows as pickerRows } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { manuscriptPassages, passageStatus } from '../lib/manuscript-location.mjs';
import { watchNarrowNow } from '../lib/narrow.mjs';
import { store$get as get, store$projectGeneration as projectGeneration, store$update as update } from "../boot.mjs";

export function reportedCell(item, name, row, passages) {
  const status = passageStatus(row.passage, passages);
  const input = `<input class="ui-cell-field" data-cl-where="${esc(item)}" value="${esc(row.where || '')}" placeholder="Section, page" aria-label="${esc(`${name}: where reported`)}">`;
  if (!status && !passages.size) return input;
  const description = status
    ? `Review linked passage for ${name}, ${status.location}${status.label ? `, ${status.label}` : ''}`
    : `Link manuscript passage for ${name}`;
  const action = uiLink({ label: status ? status.label || 'Linked' : 'Link', icon: status?.label ? 'warn' : 'link', title: description,
    attrs: { 'data-cl-passage': item, 'aria-label': description, 'aria-haspopup': 'dialog', ...(status ? { 'data-cl-linked': '' } : {}) } });
  return `<div class="cl-passage">${input}${action}</div>`;
}

function pickPassage(name, saved, passages) {
  const status = passageStatus(saved, passages);
  return pickerDialog({ id: 'checklist-passage', title: saved ? 'Review linked passage' : 'Link manuscript passage', detail: name, search: 'Search manuscript passages',
    start: saved ? { id: 'unlink', label: 'Unlink passage' } : null,
    onMount(dialog, close) {
      const search = dialog.querySelector('[name=q]'), list = dialog.querySelector('.ask-picker-list');
      const pages = document.createElement('div'); list.after(pages);
      const choices = [...passages.values()];
      const comparison = !status ? '' : disclosure({ title: status.label || 'Linked passage', open: !!status.label,
        body: `<p class="meta">Linked at ${esc(saved.location)}</p><p>${esc(saved.text)}</p>${status.current && status.label ? `<p class="meta">Current wording at ${esc(status.location)}</p><p>${esc(status.current.text)}</p>` : ''}` });
      const draw = (page = 1) => {
        const words = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
        const matched = choices.filter(c => words.every(w => `${c.location} ${c.text}`.toLocaleLowerCase().includes(w)));
        const size = 15, part = pageOf(matched, page, size);
        list.innerHTML = comparison + pickerRows(part.items.map(c => ({ value: c.blockId, title: c.location, detail: c.text })), {
          id: 'cl-matching-passages', label: 'Manuscript passages', selected: saved?.blockId, empty: '<p class="meta" role="status">No matching passages</p>' });
        pages.innerHTML = pager({ id: 'cl-passage-pages', page: part.page, pages: part.pages, total: matched.length, size, label: 'passages' });
        wirePager(pages, 'cl-passage-pages', draw);
        list.scrollTop = 0;
        list.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => close({ passage: passages.get(b.dataset.pick) }));
      };
      dialog.querySelector('[data-start="unlink"]')?.addEventListener('click', () => close({ passage: null }));
      search.oninput = () => draw();
      search.onkeydown = e => {
        const first = list.querySelector('[data-pick]');
        if (first && ['Enter', 'ArrowDown'].includes(e.key)) { e.preventDefault(); if (e.key === 'Enter') first.click(); else first.focus(); }
      };
      draw();
    } });
}

export function wireReportedCells(panel, list, ctx) {
  const region = panel.querySelector('table.cl')?.closest('.ui-table-region');
  if (region) watchNarrowNow(region, 520);
  for (const b of panel.querySelectorAll('[data-cl-passage]')) b.onclick = async () => {
    const item = b.dataset.clPassage, name = list.items.find(([id]) => id === item)?.[1] || item;
    const generation = projectGeneration(), before = get()[list.key]?.[item]?.passage;
    const choice = await pickPassage(name, before, manuscriptPassages(get()));
    if (!choice || !b.isConnected || generation !== projectGeneration()) return;
    const st = get(), current = st[list.key]?.[item]?.passage;
    if (JSON.stringify(before) !== JSON.stringify(current) || (choice.passage && passageStatus(choice.passage, manuscriptPassages(st)).label)) {
      ctx.say?.('The passage changed. Open it again to review the current wording.'); return;
    }
    update(s => {
      const rows = s[list.key] ||= {}, row = rows[item] ||= {};
      if (choice.passage) row.passage = choice.passage; else delete row.passage;
      return s;
    });
    ctx.rerender();
    requestAnimationFrame(() => {
      const controls = document.querySelectorAll(`[data-cl-passage="${CSS.escape(item)}"], [data-cl-where="${CSS.escape(item)}"]`);
      const visible = [...controls].filter(x => x.getClientRects().length);
      (visible.find(x => x.hasAttribute('data-cl-passage')) || visible[0])?.focus({ preventScroll: true });
    });
  };
}
