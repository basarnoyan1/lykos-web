// A help topic opened (lib/help-topics.mjs): the question, the concept, and what the app can do about it, each a row that goes to where it
// is done. Opened from the command palette's "How to" rows; the Advisor shows the same rows on its page and follows them with followHelp.
// Loaded when a topic is first opened.
import { lib_dialog$formDialog as formDialog, lib_dialog$pickerRows as pickerRows } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { routesFor } from './help-topics.mjs';

/** What this project has for a topic's routes: the Analysis page's Advisor, Calculators and a pooled outcome, and a plan of change syntheses. */
export async function helpHas({ get, viewOf }) {
  let has = {};
  try { has = (await viewOf('analysis')).helpHas(get()); } catch { /* the Analysis page is not at hand: its routes stay, and say so when followed */ }
  return { ...has, change: !!get()?.synthesis?.change };
}

/** Go to where a row's work is done. `topic` opens the Advisor on its question. Returns false when the place is not offered in this project. */
export async function followHelp(route, topic, { viewOf, go }) {
  if (route.view === 'analysis') {
    const v = await viewOf('analysis');
    if (!v.selectHelp(route, topic?.id)) return false;
  } else if (route.view === 'syntheses') {
    if (!(await viewOf('syntheses')).select(route.select)) return false;
  }
  await go(route.view);
  return true;
}

/** The concept of a topic as paragraphs, and its rows as a picker list (`data-pick` is the row's index in `rows`). */
export const conceptHtml = topic => topic.concept.map(s => `<p class="meta" data-help-concept>${esc(s)}</p>`).join('');
export const routeRows = (topic, rows, id) => pickerRows(rows.map((c, i) => ({ value: i, title: c.label, detail: `${c.route.where}. ${c.detail}` })), { id, label: topic.question });

/** The topic as a dialog; a row pressed closes it and goes there. */
export async function openHelp(topic, deps) {
  const rows = routesFor(topic, await helpHas(deps));
  const pick = await formDialog({ id: 'help-topic', title: topic.question, tier: 'M', confirm: null, cancel: 'Close',
    body: `<div class="ask-scroll">${conceptHtml(topic)}${routeRows(topic, rows, 'help-topic-rows')}</div>`,
    onMount: (d, close) => { for (const b of d.querySelectorAll('[data-pick]')) b.onclick = () => close({ pick: Number(b.dataset.pick) }); } });
  if (pick?.pick != null && rows[pick.pick]) await followHelp(rows[pick.pick].route, topic, deps);
}
