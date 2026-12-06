// Version pickers walk the commit chain only as far as the chosen page, search or comparison requires.
import { lib_dialog$pickerDialog as pickerDialog, lib_dialog$pickerRows as pickerRows } from "../boot.mjs";
import { lib_paging$pagerBar as pagerBar } from "../boot.mjs";
import { lib_picker_fields$recordPicker as recordPicker } from "../boot.mjs";
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { messageParts, shortId } from './vcs-log.mjs';
import { lib_dates$when as when } from "../boot.mjs";

const SIZE = 25;
const label = c => `${shortId(c.id)}, ${when(c.at)}: ${messageParts(c.message).title.slice(0, 60) || 'No message'}`;
export async function historyVersions(repo, log, tags) {
  const commits = log.slice(), index = new Map(commits.map((c, i) => [c.id, i]));
  let parent = commits.at(-1)?.parent, pending;
  // Tags carry their own names. An older named version needs one header read, regardless of its depth.
  const named = [];
  for (const [name, id] of Object.entries(tags)) {
    const c = commits[index.get(id)] || await repo.readCommit(id);
    if (c) named.push({ id, name, at: c.at, label: `${name}, ${when(c.at)}` });
  }
  named.sort((a, b) => (index.get(a.id) ?? Infinity) - (index.get(b.id) ?? Infinity) || String(b.at).localeCompare(String(a.at)));
  async function at(i) {
    if (i >= commits.length && parent) {
      pending ||= repo.readCommit(parent).then(c => {
        parent = c?.parent;
        if (c && !index.has(c.id)) { index.set(c.id, commits.length); commits.push({ id: c.id, at: c.at, message: c.message, parent }); }
        else parent = null;
      }).finally(() => { pending = null; });
      await pending;
    }
    return commits[i];
  }
  async function depth(ids) {
    const wanted = ids.filter(id => id && id !== 'working');
    while (parent && wanted.some(id => !index.has(id))) await at(commits.length);
    return Math.max(0, ...wanted.map(id => (index.get(id) ?? -1) + 1));
  }
  return { named, depth,
    choices(mode) {
      const first = mode === 'to' ? [{ id: 'working', label: 'The folder now' }] : mode === 'since' ? [{ id: '', label: 'Everything recorded' }] : [];
      const preferred = [...first, ...named.map(n => ({ id: mode === 'since' ? n.name : n.id, label: n.label, detail: n.id }))];
      return {
        selected(id) {
          const c = commits[index.get(id)];
          return preferred.find(r => r.id === id) || { id, label: c ? label(c) : shortId(id) };
        },
        async *rows() {
          yield* preferred;
          for (let i = 0; ; i++) {
            const c = await at(i); if (!c) return;
            yield { id: c.id, label: label(c), detail: c.id };
          }
        },
      };
    },
  };
}

// Keep ordinary form names and change events for both dialogs. Only the active picker's page enters the DOM.
export function versionField(id, name, title, choices, initial) {
  const row = choices.selected(initial);
  return { html: formField(title, recordPicker({ id, label: title, value: initial, records: [row] })),
    wire(form) {
      const input = form.querySelector('#' + id), button = form.querySelector(`[data-record-picker="${id}"]`); input.name = name;
      if (name !== 'to') requestAnimationFrame(() => { if (form.contains(document.activeElement)) button.focus({ preventScroll: true }); });
      button.onclick = async () => {
        const value = await pickerDialog({ id: 'history-version-picker', title: name === 'to' ? 'Later version' : name === 'from' ? 'Earlier version' : 'Start version', search: 'Find a version', onMount(d, close) {
          const q = d.querySelector('[type=search]'), host = d.querySelector('.ask-picker-list'), foot = document.createElement('div');
          host.after(foot);
          let page = 1, rows = choices.rows(), matches = [], end = false, generation = 0;
          async function draw() {
            const run = ++generation, words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
            const current = () => d.isConnected && run === generation;
            foot.replaceChildren(); host.setAttribute('aria-busy', 'true');
            try {
              while (!end && matches.length <= page * SIZE && current()) {
                const item = await rows.next(); if (!current()) return;
                end = item.done;
                if (!end && words.every(w => [item.value.id, item.value.label, item.value.detail].join(' ').toLowerCase().includes(w))) matches.push(item.value);
              }
              if (!current()) return;
              const start = (page - 1) * SIZE, shown = matches.slice(start, start + SIZE);
              host.innerHTML = pickerRows(shown.map((r, i) => ({ value: i, title: r.label, detail: r.detail })), {
                id: 'history-versions', label: 'Versions', selected: shown.findIndex(r => r.id === input.value), empty: '<p class="meta" role="status">No matching versions</p>' });
              host.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => close(shown[Number(b.dataset.pick)]); });
              foot.innerHTML = page > 1 || matches.length > SIZE ? pagerBar({ id: 'history-version-pages', label: 'Version pages',
                text: `${start + 1}–${start + shown.length}${end ? ' of ' + matches.length : ''}`,
                steps: [{ key: 'prev', disabled: page === 1 }, { key: 'next', disabled: matches.length <= page * SIZE }] }) : '';
              for (const [key, delta] of [['prev', -1], ['next', 1]]) {
                const step = foot.querySelector('#history-version-pages-bar-' + key);
                if (step) step.onclick = () => { page += delta; host.scrollTop = 0; draw().then(() => host.querySelector('[data-pick]')?.focus()); };
              }
            } catch (error) { if (current()) host.textContent = String(error.message || error); }
            finally { if (current()) host.removeAttribute('aria-busy'); }
          }
          q.oninput = () => { page = 1; host.scrollTop = 0; rows = choices.rows(); matches = []; end = false; host.replaceChildren(); foot.replaceChildren(); draw(); }; draw();
        } });
        if (!value || !button.isConnected) return;
        input.value = value.id; button.textContent = value.label;
        input.dispatchEvent(new Event('change', { bubbles: true })); button.focus({ preventScroll: true });
      };
    } };
}
