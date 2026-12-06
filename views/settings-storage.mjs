// Settings > Storage: what Lykos keeps on this machine (lib/storage-report.mjs), measured when the section is opened and after a change
// made here, never at start and never on a timer. The total and a bar of the four kinds (your data, caches, what can be removed, other)
// come first; the rows follow under their kind, largest first, each with its share of the total. Clear for each cache and for all of
// them at once, and the limit on stored PDF previews (lib/cache-budget.mjs).
// Project data and backups are reported, never cleared here; backups of projects no longer kept here, and the paper download tool,
// are removed only from their row's More, after a confirmation that names the size.
import { lib_cache_budget$formatBytes as formatBytes, lib_cache_budget$limitOptions as limitOptions, lib_cache_budget$previewLimit as previewLimit, lib_cache_budget$setPreviewLimit as setPreviewLimit } from "../boot.mjs";
import { lib_dates$plural as plural } from "../boot.mjs";
import { lib_dialog$confirmAsk as confirmAsk } from "../boot.mjs";
import { lib_native$inDesktop as inDesktop, lib_native$revealPathNative as revealPathNative } from "../boot.mjs";

// id, name, what a count is of (or a fixed detail). Kept short: the text column of a settings row is about 28 characters at 760.
const ROWS = [
  ['project', 'Project data', ''],
  ['backups', 'Backups', ''],
  ['folderBackups', 'Folder backups', e => plural(e, 'copy', 'copies')],
  ['previews', 'PDF previews', e => `Page text of ${plural(e, 'PDF')}`],
  ['fulltext', 'Full-text index', e => plural(e, 'PDF')],
  ['packages', 'R packages', e => plural(e, 'package')],
  ['folderCache', 'Folder cache', e => plural(e, 'file')],
  ['models', 'Model catalog', e => plural(e, 'list')],
  ['orphans', 'Backups of removed projects', e => plural(e, 'file')],
  ['paperbot', 'Paper download tool', 'Python environment'],
  ['other', 'Web view and app files', 'Web cache and site data'],
];
const NAME = Object.fromEntries(ROWS.map(([id, name]) => [id, name]));
// The kinds of storage, in the order of the usage bar and the page: what each is is said once, by its typed tag, not row by row (owner,
// 6 Dec 2026: "storage view and options could be much better"). Kept: never cleared here. Rebuilt when needed: Clear. Not rebuilt: Remove,
// in the row's More, after a confirmation that names the size. Tone: the bar segment's shade, neutral (plan §2, Visual discipline).
const GROUPS = [
  { id: 'data', name: 'Your data', tag: 'Kept', tone: 1, rows: ['project', 'backups', 'folderBackups'] },
  { id: 'caches', name: 'Caches', tag: 'Rebuilt when needed', tone: 2, rows: ['previews', 'fulltext', 'packages', 'folderCache', 'models'] },
  { id: 'removable', name: 'Can be removed', tag: 'Not rebuilt', tone: 3, rows: ['orphans', 'paperbot'] },
  { id: 'other', name: 'Other', tag: 'Web view', tone: 4, rows: ['other'] },
];
// Rows whose files can be shown in Finder (desktop): the open folder's backups, the app's backups folder, the removed projects' backups.
const SHOW = { folderBackups: true, backups: true, orphans: true };
const CLEAR = { previews: true, fulltext: true, packages: true, models: true, folderCache: true };
// Kept things that may go when the person says so: in the row's More, never a visible button.
const REMOVE = {
  orphans: r => ['Remove backups of removed projects?', `${formatBytes(r.bytes)} in ${plural(r.entries, 'file')}: copies of projects no longer kept in Lykos. They cannot be restored afterwards.`],
  paperbot: r => ['Remove the paper download tool?', `${formatBytes(r.bytes)}. Paper downloads through it stop until it is installed again.`],
};
// What is lost, said before it goes: only where clearing costs more than drawing a page again.
const ASK = {
  fulltext: r => ['Clear the full-text index?', `${formatBytes(r.bytes)} for ${plural(r.entries, 'PDF')}. Full-text search misses them until they are indexed again, as they are opened.`],
  packages: r => ['Clear R packages?', `${formatBytes(r.bytes)} of analysis packages. The next analysis downloads them again and needs an internet connection.`],
};

let measured = null;   // the measurement while the section stays open; forgotten when it closes, so opening it measures again

const share = (bytes, total) => (total > 0 ? Math.min(1, Math.max(0, bytes / total)) : 0);
const percent = f => (f >= 0.995 ? '100%' : f >= 0.01 ? `${Math.round(f * 100)}%` : f > 0 ? 'Under 1%' : '0%');

/** The caches that hold something: their ids and their sum. */
const cachesOf = result => { const ids = Object.keys(CLEAR).filter(id => result.rows[id]?.bytes || result.rows[id]?.entries); return { ids, bytes: ids.reduce((n, id) => n + (result.rows[id].bytes || 0), 0) }; };

/** The rows, for the section's body. `srow` is Settings' row builder. */
export function storageBody(srow) {
  const live = id => ({ id: `storage-${id}` });
  const desktop = inDesktop();
  const finder = id => ({ id: `storage-reveal-${id}`, label: 'Show in Finder', icon: 'folder' });
  const row = id => srow(NAME[id], { desc: '', live: live(id), find: 'storage cache disk size backups',
    ...(CLEAR[id] ? { actions: [{ id: `storage-clear-${id}`, label: 'Clear', disabled: true }] }
      : REMOVE[id] ? { overflow: [...(id === 'orphans' && desktop ? [finder(id)] : []), { id: `storage-remove-${id}`, label: 'Remove', danger: true }] }
      : SHOW[id] && desktop ? { overflow: [finder(id)] }
      // the web view's caches (HTTP, memory, fetch, offline): WebKit clears them; never its databases, local storage or cookies
      : id === 'other' && desktop ? { actions: [{ id: 'storage-webcache', label: 'Clear web cache', disabled: true }] }
      : { readout: true }) });
  const extra = {
    // In a tab only: whether the browser keeps it all (lib/storage-keep.mjs); Keep asks it to, and is disabled once it is.
    data: desktop ? [] : [srow('Browser storage', { desc: '', live: live('kept'), find: 'storage persist keep browser cleared evicted',
      actions: [{ id: 'storage-keep', label: 'Keep', disabled: true }] }),
    // In a tab only: the project's daily safety copies (lib/browser-backups.mjs); Download latest saves one Import project… reads back.
    srow('Safety copies', { desc: '', live: live('copies'), find: 'storage backup safety copy restore download',
      actions: [{ id: 'storage-copy-download', label: 'Download latest', icon: 'download', disabled: true }] })],
    caches: [srow('PDF preview limit', { find: 'storage cache limit pdf previews least recently opened',
      filters: [{ type: 'select', id: 'storage-limit', label: 'PDF preview limit', options: limitOptions(), value: previewLimit() }] })],
  };
  // The caches' own head row: their sum and one Clear for all of them, asked once with what each holds.
  const allCaches = srow('All caches', { desc: '', live: live('caches'), find: 'storage cache clear all',
    actions: [{ id: 'storage-clear-all', label: 'Clear all', disabled: true }] });
  const legend = GROUPS.map(g => `<li class="stor-key" data-stor-key="${g.id}"><i class="stor-dot" data-tone="${g.tone}" aria-hidden="true"></i>
      <span class="stor-key-name">${g.name}</span><span class="stor-key-size" id="storage-key-${g.id}"></span></li>`).join('');
  const summary = `<div class="stor-summary" id="storage-summary">
    <div class="stor-total"><span class="stor-total-name">Used on this computer</span><span class="stor-total-size" id="storage-total" role="status"></span></div>
    <div class="stor-usage" id="storage-bar" role="img" aria-label="Storage by kind">${GROUPS.map(g => `<i class="stor-seg" data-tone="${g.tone}" data-stor-seg="${g.id}"></i>`).join('')}</div>
    <ul class="stor-legend">${legend}</ul></div>`;
  const group = g => `<div class="stor-group" data-stor-group="${g.id}">
    <h3 class="setl-subhead stor-subhead"><span>${g.name}</span><span class="stor-tag">${g.tag}</span></h3>
    ${g.id === 'caches' ? allCaches : ''}<div class="stor-rows">${g.rows.map(row).join('')}</div>${(extra[g.id] || []).join('')}</div>`;
  return summary + GROUPS.map(group).join('');
}

/** Measures and fills the rows when the section is open; forgets the measurement when it is not. */
export function wireStorage(el, open) {
  if (!open) { measured = null; return; }
  const rowText = (id, text) => { const out = el.querySelector(`#storage-${id}`); if (out && out.textContent !== text) out.textContent = text; };
  const paint = result => {
    if (!el.isConnected) return;
    const total = result.total || 0;
    for (const [id, , detail] of ROWS) {
      const r = result.rows[id], row = el.querySelector(`#storage-${id}`)?.closest('.ui-settings-row');
      if (row) row.hidden = !r;
      if (!r) continue;
      rowText(id, [formatBytes(r.bytes), typeof detail === 'function' ? (r.entries ? detail(r.entries) : 'None') : detail].filter(Boolean).join(', '));
      // the row's share of the whole, as a thin bar under its text: the largest rows are seen first
      const text = row?.querySelector('.ui-settings-text');
      if (text) {
        const f = share(r.bytes, total);
        let bar = text.querySelector('.stor-share');
        if (!bar) { bar = document.createElement('span'); bar.className = 'stor-share'; bar.innerHTML = '<i></i>'; text.append(bar); }
        bar.style.setProperty('--w', f.toFixed(4));
        bar.title = `${percent(f)} of ${formatBytes(total)}`;
      }
      const clear = el.querySelector(`#storage-clear-${id}`);
      if (clear) clear.disabled = !r.bytes && !r.entries;
    }
    // each kind: its rows largest first, its sum in the legend and its segment of the bar; a kind with nothing measured is not shown
    for (const g of GROUPS) {
      const box = el.querySelector(`[data-stor-group="${g.id}"]`);
      const here = g.rows.filter(id => result.rows[id]);
      const bytes = here.reduce((n, id) => n + (result.rows[id].bytes || 0), 0);
      const rows = box?.querySelector('.stor-rows');
      if (rows) {
        const sorted = [...rows.children].sort((a, b) => (sizeOf(b) - sizeOf(a)));
        if (sorted.some((x, i) => rows.children[i] !== x)) rows.append(...sorted);
      }
      if (box) box.hidden = !here.length && !box.querySelector(':scope > .ui-settings-row');
      const key = el.querySelector(`[data-stor-key="${g.id}"]`);
      if (key) key.hidden = !here.length;
      const size = el.querySelector(`#storage-key-${g.id}`);
      if (size) size.textContent = here.length ? `${formatBytes(bytes)}, ${percent(share(bytes, total))}` : '';
      const seg = el.querySelector(`[data-stor-seg="${g.id}"]`);
      if (seg) { seg.style.setProperty('--w', share(bytes, total).toFixed(4)); seg.hidden = !bytes; seg.title = `${g.name}: ${formatBytes(bytes)}`; }
    }
    const web = el.querySelector('#storage-webcache');
    if (web) web.disabled = !result.rows.other?.bytes;
    const caches = cachesOf(result);
    rowText('caches', caches.ids.length ? `${formatBytes(caches.bytes)} in ${plural(caches.ids.length, 'cache')}` : 'None');
    const all = el.querySelector('#storage-clear-all');
    if (all) all.disabled = !caches.ids.length;
    rowText('total', `${formatBytes(total)}${result.capped ? ' or more' : ''}`);
  };
  // the measured size of a row element, for sorting (its row's id names it)
  const sizeOf = rowEl => { const id = rowEl.querySelector('[id^="storage-"][role="status"]')?.id.slice(8); return (measuredNow?.rows[id]?.bytes) ?? -1; };
  let measuredNow = null;
  const measure = () => {
    if (!measured) { for (const [id] of ROWS) rowText(id, 'Measuring'); rowText('total', 'Measuring'); rowText('caches', 'Measuring'); }
    measured ||= import('../lib/storage-report.mjs').then(m => m.measureStorage());
    measured.then(r => { measuredNow = r; paint(r); }, err => rowText('total', `Not measured: ${err.message}`));
  };
  // A shell command this build may not have yet (the Mac app before its next install): the row says so and keeps working otherwise.
  const NEEDS_UPDATE = 'Needs the next app install';
  const nativeFn = async name => { const m = await import('../lib/native-extra.mjs'); return typeof m[name] === 'function' ? m[name] : null; };
  for (const id of Object.keys(SHOW)) {
    const reveal = el.querySelector(`#storage-reveal-${id}`); if (!reveal) continue;
    reveal.onclick = async () => {
      try {
        if (id === 'folderBackups') {
          const path = (await import('../lib/projects.mjs')).activeFolder?.()?.abs?.('.lykos/backups');
          if (!path) { rowText(id, 'Not a folder on this computer'); return; }
          await revealPathNative(path); return;
        }
        const show = await nativeFn('revealAppBackupNative');
        if (!show) { rowText(id, NEEDS_UPDATE); return; }
        await show();
      } catch (err) { rowText(id, `Not shown: ${err.message || err}`); }
    };
  }
  const webcache = el.querySelector('#storage-webcache');
  if (webcache) webcache.onclick = async () => {
    const clear = await nativeFn('clearWebCacheNative');
    if (!clear) { rowText('other', NEEDS_UPDATE); return; }
    webcache.disabled = true; rowText('other', 'Clearing');
    try { await clear(); } catch (err) { rowText('other', `Not cleared: ${err.message || err}`); return; }
    measured = null; measure();
  };
  const clearAll = el.querySelector('#storage-clear-all');
  if (clearAll) clearAll.onclick = async () => {
    const result = await measured; if (!result) return;
    const { ids, bytes } = cachesOf(result); if (!ids.length) return;
    const detail = `${ids.map(id => `${NAME[id]} ${formatBytes(result.rows[id].bytes)}`).join(', ')}.${ids.includes('packages') ? ' R packages download again on the next analysis.' : ''}`;
    if (!await confirmAsk(`Clear ${formatBytes(bytes)} of caches?`, { detail, confirm: 'Clear all', danger: ids.some(id => ASK[id]) })) return;
    clearAll.disabled = true; rowText('caches', 'Clearing');
    const report = await import('../lib/storage-report.mjs');
    const failed = [];
    for (const id of ids) { rowText(id, 'Clearing'); await report.clearCache(id).catch(() => failed.push(NAME[id])); }
    measured = null; measure();
    if (failed.length) measured.then(() => rowText('caches', `Not cleared: ${failed.join(', ')}`));
  };
  for (const id of Object.keys(REMOVE)) {
    const button = el.querySelector(`#storage-remove-${id}`); if (!button) continue;
    button.onclick = async () => {
      const row = (await measured)?.rows[id]; if (!row) return;
      const [title, detail] = REMOVE[id](row);
      if (!await confirmAsk(title, { detail, confirm: 'Remove', danger: true })) return;
      rowText(id, 'Removing');
      try { await (await import('../lib/storage-report.mjs')).removeStored(id); }
      catch (err) { rowText(id, `Not removed: ${err.message}`); return; }
      measured = null; measure();
    };
  }
  for (const id of Object.keys(CLEAR)) {
    const button = el.querySelector(`#storage-clear-${id}`); if (!button) continue;
    button.onclick = async () => {
      const row = (await measured)?.rows[id];
      if (ASK[id] && row) { const [title, detail] = ASK[id](row); if (!await confirmAsk(title, { detail, confirm: 'Clear', danger: true })) return; }
      button.disabled = true; rowText(id, 'Clearing');
      try { await (await import('../lib/storage-report.mjs')).clearCache(id); }
      catch (err) { rowText(id, `Not cleared: ${err.message}`); return; }
      measured = null; measure();
    };
  }
  const keep = el.querySelector('#storage-keep');
  if (keep) {
    const KEPT = { true: 'Kept', false: 'The browser may clear it', null: 'Not reported by this browser' };
    const show = kept => { rowText('kept', KEPT[kept]); keep.disabled = kept !== false; };
    import('../lib/storage-keep.mjs').then(m => m.storageKept()).then(show, () => show(null));
    keep.onclick = async () => { keep.disabled = true; show(await (await import('../lib/storage-keep.mjs')).keepStorage()); };
  }
  const download = el.querySelector('#storage-copy-download');
  if (download) {
    const copiesOf = async () => { const [b, p] = await Promise.all([import('../lib/browser-backups.mjs'), import('../lib/projects.mjs')]); return { b, p, list: p.isNone() || !b.canKeepCopies() ? [] : await b.listCopies(p.currentId()) }; };
    copiesOf().then(({ list }) => { rowText('copies', list.length ? `${plural(list.length, 'copy', 'copies')}, latest ${list[0].day}` : 'None yet'); download.disabled = !list.length; },
      err => rowText('copies', `Not read: ${err.message}`));
    download.onclick = async () => {
      const { b, list } = await copiesOf(); if (!list.length) return;
      const blob = await b.copyBlob(list[0].key);
      if (blob) await (await import('../lib/save.mjs')).saveFile(blob, list[0].file, 'application/gzip');
    };
  }
  const limit = el.querySelector('#storage-limit');
  if (limit) limit.onchange = async () => {
    setPreviewLimit(limit.value);
    await (await import('../lib/files.mjs')).trimDocText().catch(() => 0);
    measured = null; measure();
  };
  measure();
}
