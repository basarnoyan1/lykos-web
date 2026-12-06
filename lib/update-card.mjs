// The update card (30 Nov 2026, owner via the coordinator: "looks much better and more appealing"): one card for a new build of Lykos,
// whether it comes from the published feed (lib/app-update.mjs) or from this checkout (lib/source-update.mjs). It says which build,
// what changed, how the download goes, that projects are safe, and offers Restart and update (or Reload, for new pages only) with Later. A pure function of the
// updater's state, so every phase can be drawn and tested without a feed; lib/app-update.mjs floats it at the window's corner and
// Settings > About draws it in place. Not a shell notice: a notice is one clipped line and two acts, and this card holds a list,
// a bar and a fixed status line (UI_Guidelines, Components, "Update card").
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";

/** Phases drawn as a card; the rest (idle, checking, current, unavailable) stay a line in Settings > About. */
export const CARD_PHASES = Object.freeze(['downloading', 'ready', 'restarting', 'waiting', 'manual', 'failed', 'updated']);
export const hasCard = s => !!s && CARD_PHASES.includes(s.phase) && (s.phase !== 'failed' || !!s.retry);
export const NOTES_SHOWN = 4;

const mb = n => `${(n / 1048576).toFixed(n >= 10 * 1048576 ? 0 : 1)} MB`;

/** The share of the download done, 0..1 (0 while the size is not known). */
export const share = s => s.step === 'check' ? 1 : s.total > 0 ? Math.max(0, Math.min(1, (s.got || 0) / s.total)) : 0;

/** The status line's words: where the update stands, one line. */
export function statusText(s) {
  if (s.note) return s.note;
  if (s.phase === 'downloading') {
    if (s.step === 'check') return 'Checking the download';
    return s.total > 0 ? `Downloading, ${mb(s.got || 0)} of ${mb(s.total)}` : 'Downloading';
  }
  return ({
    ready: 'Downloaded and checked. Installs when Lykos quits',
    // (reload: new pages from this checkout, taken by reloading the window; tools/web-update.mjs)
    restarting: s.blockers?.length ? `${s.reload ? 'Reloads' : 'Restarts'} when ${s.blockers.join(' and ')}` : s.reload ? 'Saving and reloading' : 'Saving and restarting',
    waiting: s.blockers?.length ? `${s.reload ? 'Reloads' : 'Restarts'} when ${s.blockers.join(' and ')}` : s.reload ? 'Built and checked. Reload to use it' : 'Built and checked. Installs when Lykos quits',
    manual: 'This copy cannot replace itself. Download the new one',
    failed: `Not downloaded: ${s.error || 'the download stopped'}`,
    updated: 'Installed',
  })[s.phase] || '';
}

/** The title and the line under it. */
export function heading(s) {
  const title = s.phase === 'updated' ? `Updated to Lykos ${s.version}` : `Lykos ${s.version || 'update'}`;
  const meta = [s.phase === 'updated' ? '' : s.source ? 'New build' : 'Update available',
    s.build ? `build ${Number(s.build).toLocaleString('en')}` : '', s.commit ? String(s.commit).slice(0, 7) : '', s.size > 0 ? mb(s.size) : '']
    .filter(Boolean).join(', ');
  return { title, meta: meta.charAt(0).toUpperCase() + meta.slice(1) };
}

/** The acts in the foot: [quiet, primary]. Ids are fixed so a phase change swaps labels in place. */
export function acts(s, { float = true } = {}) {
  const id = s.id || 'update-card';
  const later = float ? [{ id: `${id}-later`, label: s.phase === 'updated' ? 'Close' : 'Later', role: 'quiet', keep: true, attrs: { 'data-update-act': 'later' } }] : [];
  if (s.phase === 'updated') return float ? later : [];
  const primary = s.phase === 'manual' ? { label: 'Download', act: 'download' }
    : s.phase === 'failed' ? { label: 'Try again', act: 'retry' }
    : { label: s.reload ? 'Reload' : 'Restart and update', act: 'restart', disabled: !['ready', 'waiting'].includes(s.phase) };
  return [...later, { id: `${id}-go`, label: primary.label, role: 'primary', keep: true, disabled: !!primary.disabled, attrs: { 'data-update-act': primary.act } }];
}

const meter = s => {
  const p = share(s), busy = s.phase === 'downloading' || s.phase === 'restarting';
  const lead = s.phase === 'failed' ? icon('warn', { size: 16 }) : ['ready', 'waiting', 'updated'].includes(s.phase) ? icon('check', { size: 16 }) : '';
  // the library's progress bar (lib/ui-meter.mjs): a native <progress>, so no inline style (the app's CSP drops them)
  const bar = s.phase === 'downloading' ? `<progress class="ui-meter-bar upd-progress" max="1000" value="${Math.round(p * 1000)}" aria-label="Download"></progress>` : '';
  return `<div class="upd-status" data-phase="${esc(s.phase)}"${busy ? ' aria-busy="true"' : ''}>${lead ? `<span class="upd-status-mark">${lead}</span>` : ''}<span class="upd-status-text" title="${esc(statusText(s))}">${esc(statusText(s))}</span>${bar}</div>`;
};

const notesHtml = notes => {
  const list = [].concat(notes || []).map(n => String(n ?? '').trim()).filter(Boolean);
  if (!list.length) return '';
  const li = xs => xs.map(n => `<li>${esc(n)}</li>`).join('');
  const more = list.slice(NOTES_SHOWN);
  return `<div class="upd-new"><h3 class="upd-new-title">What's new</h3><ul class="upd-notes">${li(list.slice(0, NOTES_SHOWN))}</ul>${more.length
    ? `<details class="upd-more"><summary>Show ${more.length} more</summary><ul class="upd-notes">${li(more)}</ul></details>` : ''}</div>`;
};

/**
 * The card as markup. `s` is the updater's state ({ phase, version, build, commit, size, notes, got, total, step, error, blockers,
 * source }); `float` draws it at the window's corner with Later, else in place (Settings > About) without it.
 */
export function updateCardHtml(s, { float = true, id = s.id || 'update-card' } = {}) {
  if (!hasCard(s)) return '';
  const { title, meta } = heading(s);
  const safe = s.phase === 'manual' || s.phase === 'failed' ? ''
    : `<p class="upd-safe">${icon('backup', { size: 16 })}<span>${s.phase === 'updated' ? 'Your projects are safe. Each is brought forward as it opens, with a copy kept first.'
      : 'Your projects are safe. Each is brought forward automatically, with a copy kept first.'}</span></p>`;
  const foot = acts({ ...s, id }, { float });
  return `<section class="upd-card${float ? ' upd-card-float' : ''}" id="${esc(id)}" data-phase="${esc(s.phase)}" aria-labelledby="${esc(id)}-title" aria-live="polite">
<div class="upd-ident"><img class="upd-icon" src="./assets/app/icon.svg" alt="" width="40" height="40"><div class="upd-ident-text"><h2 class="upd-title" id="${esc(id)}-title">${esc(title)}</h2><p class="upd-meta">${esc(meta)}</p></div></div>
${notesHtml(s.notes)}${meter(s)}${safe}${foot.length ? uiBar({ kind: 'foot', cls: 'upd-foot', label: 'Update', id: `${id}-foot`, actions: foot }) : ''}</section>`;
}

/** Moves the bar and its words in place while a download runs (no redraw, so nothing under the pointer moves). */
export function updateCardProgress(el, s) {
  const st = el?.querySelector?.('.upd-status');
  if (!st || st.dataset.phase !== s.phase) return false;
  const p = share(s);
  const bar = st.querySelector('.upd-progress'); if (bar) bar.value = Math.round(p * 1000);
  const t = st.querySelector('.upd-status-text'); if (t) { t.textContent = statusText(s); t.title = t.textContent; }
  return true;
}
