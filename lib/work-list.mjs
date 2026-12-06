// What is running, as one list (plan "Lykos v1 interface plan", the "Work in progress" screen): each running job with its step, the time
// it has run, a bar when it counts, and Stop; then the chat model and today's spend. The title bar's pill (the shell, "Fix the window's
// top left corner") opens it with openWorkList(button); the status bar's job text can too. Built from typed job records (lib/jobs.mjs),
// no written sentences: a job's label, its progress text as the job reports it, a time and a count.
import { store$get as get, store$getVersion as getVersion } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_jobs$running as running, lib_jobs$cancel as cancel, lib_jobs$onProgress as onProgress, lib_jobs$onChange as onChange } from "../boot.mjs";
import { lib_menu$showPopover as showPopover, lib_menu$closePopover as closePopover } from "../boot.mjs";
import { createChatSpendReader } from './status-cost.mjs';

/** Minutes and seconds since `at`, as a clock reads ("0:42", "12:05", "1:02:10"). */
export function elapsed(at, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - Date.parse(at)) / 1000));
  if (!Number.isFinite(s)) return '';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** The running jobs as rows of data: { id, title, step, time, pct (0 to 100, or null), threadId, stopping }. */
export function workItems(list = running(), now = Date.now()) {
  return list.map(j => {
    const counted = Number(j.total) > 0, step = j.progress ? String(j.progress) : counted ? `${j.done || 0} of ${j.total}` : '';
    return { id: j.id, title: j.label || 'Job', step, time: j.startedAt ? elapsed(j.startedAt, now) : '',
      pct: counted ? Math.max(0, Math.min(100, Math.round(((j.done || 0) / j.total) * 100))) : null, threadId: j.threadId || null, stopping: !!j.stop };
  });
}

/** Stops a job: an assistant turn through its chat (it aborts at once), any other job by asking it to stop at its next check. */
export async function stopWork(item) {
  if (item.threadId) { const a = await import('./assistant.mjs'); a.stopThread(item.threadId); }
  cancel(item.id);
}

const spend = createChatSpendReader();
/** The chat model and today's spend ("Claude Opus 5.5, $0.42 today", or "No model"), and whether it runs on a ChatGPT plan (its Usage then shows). */
/** The chat model's line: its short name, a ChatGPT plan, today's spend; `plan` when the plan's usage can be shown. */
export async function modelLine() {
  try {
    const [assistant, settings, profile] = await Promise.all([import('./assistant.mjs'), import('./model-settings.mjs'), import('./ai-profile.mjs')]);
    const cfg = assistant.sessionProfile(settings.profiles(), settings.modelFor('chat'));
    if (!profile.configured(cfg)) return { text: 'No model', plan: false };
    const spent = cfg.provider === 'chatgpt' ? 0 : spend(get(), getVersion());
    return { text: [profile.shortModel(cfg.model, cfg), cfg.provider === 'chatgpt' ? 'ChatGPT plan' : '', spent ? `$${spent < 0.01 ? spent.toFixed(4) : spent.toFixed(2)} today` : ''].filter(Boolean).join(', '), plan: cfg.provider === 'chatgpt' };
  } catch { return { text: '', plan: false }; }
}

/**
 * The list's html for `items`, the `extras` that run besides the jobs (plan v1: no status bar; app.mjs workExtras: { key, title, step, acts:
 * [{ id, label }] }: the agents at work in the folder, a stopped extraction, papers being identified, the folder being read) and the model line
 * (a string, or { text, plan }): the model opens its menu, Usage the plan's.
 */
export function workListHtml(items, model = '', extras = []) {
  // one job a row: its name and time on the first line, its step under it, Stop at the end; a bar under the row when it counts
  const rows = items.map((w, i) => `<li class="work-item" data-work="${esc(w.id)}"><span class="work-title">${esc(w.title)}</span><span class="work-time">${esc(w.time)}</span>`
    + `<button type="button" class="work-stop" id="work-stop-${i}" data-work-stop="${i}"${w.stopping ? ' disabled' : ''}>${w.stopping ? 'Stopping' : 'Stop'}</button>`
    + `${w.step ? `<span class="work-step meta">${esc(w.step)}</span>` : ''}`
    + `${w.pct != null ? `<progress class="work-meter" max="100" value="${w.pct}" aria-label="${esc(`${w.title}: ${w.pct}%`)}"></progress>` : ''}</li>`).join('')
    + extras.map(x => `<li class="work-item" data-work-extra="${esc(x.key)}"><span class="work-title" title="${esc(x.title)}">${esc(x.title)}</span><span class="work-time"></span>`
      + ((x.acts || []).length > 1 ? uiBar({ kind: 'tools', density: 'dense', label: x.title, id: `work-${x.key}-acts`, actions: x.acts.map((a, i) => ({ id: `work-${x.key}-${a.id}`, label: a.label, role: i ? 'quiet' : 'secondary', attrs: { 'data-work-act': `${x.key}:${a.id}` } })) })
        : (x.acts || []).map(a => `<button type="button" class="work-stop" id="work-${esc(x.key)}-${esc(a.id)}" data-work-act="${esc(x.key)}:${esc(a.id)}">${esc(a.label)}</button>`).join(''))
      + `${x.step ? `<span class="work-step meta">${esc(x.step)}</span>` : ''}</li>`).join('');
  const m = typeof model === 'string' ? { text: model, plan: false } : model || { text: '' };
  const foot = m.text ? `<div class="work-model"><button type="button" class="work-model-btn" id="work-model" aria-haspopup="menu" title="Chat and task models">${esc(m.text)}</button>`
    + `${m.plan ? '<button type="button" class="work-stop" id="work-usage" aria-haspopup="menu">Usage</button>' : ''}</div>` : '';
  return `<div class="work-list">${rows ? `<ul class="work-items" aria-label="Running">${rows}</ul>` : '<p class="meta work-none">Nothing running</p>'}${foot}</div>`;
}

/**
 * Opens the list under `anchor`; it redraws while open as jobs report progress, start and end. `extras()` answers what runs besides the jobs,
 * `onExtra(key, act, anchor)` runs an extra's act, `onModel(anchor)` and `onUsage(anchor)` open the model's and the plan's menus.
 * Returns a function that closes it.
 */
export async function openWorkList(anchor, { extras = () => [], onExtra = () => {}, onModel = () => {}, onUsage = () => {} } = {}) {
  let items = workItems(), more = extras();
  const model = await modelLine();
  const el = showPopover(anchor, { label: 'Running', html: workListHtml(items, model, more), className: 'work-pop' });
  if (!el) return () => {};
  const wire = () => {
    el.querySelectorAll('[data-work-stop]').forEach(b => { b.onclick = () => { const w = items[Number(b.dataset.workStop)]; if (w) { b.disabled = true; stopWork(w); } }; });
    el.querySelectorAll('[data-work-act]').forEach(b => { b.onclick = () => { const [key, act] = b.dataset.workAct.split(':'); closePopover(); onExtra(key, act, anchor); }; });
    const mb = el.querySelector('#work-model'); if (mb) mb.onclick = () => { closePopover(); onModel(anchor); };
    const ub = el.querySelector('#work-usage'); if (ub) ub.onclick = () => { closePopover(); onUsage(anchor); };
  };
  const draw = () => { if (!el.isConnected) { off(); return; } items = workItems(); more = extras(); el.innerHTML = workListHtml(items, model, more); wire(); };
  const offs = [onProgress(draw), onChange(draw)], timer = setInterval(draw, 1000);
  const off = () => { offs.forEach(f => f()); clearInterval(timer); };
  wire();
  return () => { off(); closePopover(); };
}
