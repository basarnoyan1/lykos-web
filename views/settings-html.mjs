// Settings › Project › HTML output. The page builder and destination stay out of Settings until this section opens.
export function htmlOutputBody(row, text, supported) {
  if (!supported) return row('HTML output folder', { readout: true, desc: 'Choose a folder in Lykos for Mac or a browser with folder access.' });
  return row('HTML output folder', { live: { id: 's-html-folder' }, desc: 'No folder chosen', find: 'HTML output sync path location destination',
    actions: [{ id: 's-html-choose', label: 'Choose folder', icon: 'folder', disabled: true }], overflow: [{ id: 's-html-remove', label: 'Remove folder', icon: 'close', disabled: true }] })
    + row('File name', { filters: [text({ id: 's-html-stem', label: 'File name before the date', attrs: { maxlength: 200, spellcheck: false, disabled: true } })] })
    + row('Automatic sync', { desc: 'Choose a folder to start syncing.', live: { id: 's-html-status' }, find: 'html output last updated saved retry',
      actions: [{ id: 's-html-now', label: 'Sync now', icon: 'refresh', disabled: true }] });
}

let disconnect;
const wired = new WeakSet();
export async function wireHtmlOutput(pane, project) {
  const choose = pane.querySelector('#s-html-choose');
  if (!choose || wired.has(pane)) return;
  wired.add(pane);
  disconnect?.();
  const S = await import('../lib/summary-sync.mjs');
  const { lastWrite } = await import('./summary-sync-dialog.mjs');
  if (!pane.isConnected) return;
  const folder = pane.querySelector('#s-html-folder'), status = pane.querySelector('#s-html-status');
  const now = pane.querySelector('#s-html-now'), remove = pane.querySelector('#s-html-remove'), stem = pane.querySelector('#s-html-stem');
  const allowed = await S.canSetOutput();
  if (!pane.isConnected) return;
  let current, busy = false;
  function draw(r) {
    current = r;
    const ready = !!r?.folder;
    folder.textContent = r?.folder || 'No folder chosen';
    folder.title = r?.folder || '';
    choose.disabled = !allowed || busy;
    remove.disabled = stem.disabled = !ready || busy;
    now.disabled = !ready || busy || S.syncWriting();
    if (document.activeElement !== stem) stem.value = r?.stem || S.summaryStem('', project);
    status.textContent = !allowed ? 'Open the project from its folder to choose an output path.'
      : !ready ? 'Choose a folder to start syncing.'
      : S.syncWriting() ? 'Writing the HTML output…'
      : r.error ? lastWrite(r) : !r.sync ? 'Paused. Sync now resumes automatic updates.'
      : (r.at ? lastWrite(r) + '. ' : '') + 'Updates after ten minutes without changes, at most once an hour.';
  }
  const act = async (fn, message) => {
    busy = true; draw(current);
    if (message) status.textContent = message;
    let error = '';
    try { await fn(); } catch (err) { error = err.message || String(err); }
    finally { busy = false; if (pane.isConnected) { draw(current); if (error) status.textContent = error; } }
  };
  choose.onclick = () => act(() => S.pickFolder());
  remove.onclick = () => act(() => S.setSetting({ folder: null }));
  now.onclick = () => act(() => current?.sync ? S.syncNow() : S.setSetting({ sync: true }), 'Writing the HTML output…');
  stem.onchange = () => {
    const value = S.summaryStem(stem.value, project);
    stem.value = value;
    if (value !== (current?.stem || S.summaryStem('', project))) void act(() => S.setSetting({ stem: value, sync: true }));
  };
  let received = false;
  const off = S.onSetting(r => { if (pane.isConnected) { received = true; draw(r); } else off(); });
  disconnect = off;
  try {
    const r = await S.readSetting();
    if (!received) draw(r);
  } catch (err) {
    if (!received) { draw(null); status.textContent = err.message; }
  }
}
