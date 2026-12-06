// The Advisor (docs/Analysis_Advisor.md): an item of the Analysis page's Tools. It shows, from the project as it stands, what would help
// the review most (lib/analysis-opportunities.mjs: outcomes to extract, authors to ask, studies that reach a funnel test, models the data
// allow) and how each outcome is analysed (lib/analysis-advisor.mjs), each item tagged Registered, Data-driven or Proposed, post hoc. It
// reads and never changes the registered plan: a proposal is a line to read, not a setting to apply.
import { store$get as get, store$getVersion as getVersion } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_dates$plural as plural } from "../boot.mjs";
import { lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { catalogFromState } from '../lib/analysis-catalog.mjs';
import { planOpportunities, adviseOutcome } from '../lib/analysis-opportunities.mjs';
import { adviceTag } from '../lib/analysis-advisor.mjs';
import { advisorHtml, costText, choiceText } from '../lib/advisor-view.mjs';
import { HELP_TOPICS, routesFor, adviceFor } from '../lib/help-topics.mjs';

// One plan per project version: the title bar and the page ask for it on the same paint.
let cache = { version: -1, s: null, value: null };
function advice(s = get()) {
  if (cache.version === getVersion() && cache.s === s) return cache.value;
  let value;
  try {
    const catalog = catalogFromState(s), plan = planOpportunities(catalog);
    const outcomes = catalog.outcomes.filter(o => o.rows.length).map(o => ({ o, a: adviseOutcome(catalog, o.id) })).filter(x => x.a);
    value = { catalog, plan, outcomes };
  } catch (error) { value = { error: error.message }; }
  cache = { version: getVersion(), s, value };
  return value;
}

// A change review's advice (lib/change-advice.mjs): read from the rows the primary analysis pools, which costs up to a few seconds on a
// large review (each planned subgroup is a set of fits), so it is made only when this page is open, off the first paint, once per project
// version. The title bar's line never asks for it. The modules come with the first request: the Analysis page's own graph stays as it is.
let change = { version: -1, s: null, value: undefined, pending: null };
const changeKnown = s => (change.version === getVersion() && change.s === s ? change.value : undefined);
function changeAdviceSoon(s, registered) {
  if (change.pending && change.pending.s === s) return change.pending.promise;
  const version = getVersion();
  const promise = (async () => {
    const [records, run, explorer, asker] = await Promise.all([
      import('../lib/change-records.mjs'), import('../lib/change-run.mjs'), import('../lib/change-explore.mjs'), import('../lib/explore-run.mjs')]);
    let value = null;
    try {
      const inputs = records.changeInputsKnown(s) || await run.changeInputsInParts(s) || records.changeInputs(get());
      const r = inputs && explorer.primaryOf(inputs);
      // the subgroups' fits in Explore's worker (lib/explore-worker.mjs): the page answers presses meanwhile (about 0.8 s on the sham review)
      if (r?.prim?.length) value = await asker.changeAdviceSoon(r.prim, r.plan, { registered });
    } catch (error) { value = { error: String(error?.message || error).slice(0, 200) }; }
    change = { version, s, value, pending: null };
    return value;
  })();
  change.pending = { s, promise };
  return promise;
}

export const advisorLine = s => { const a = advice(s); return a.error ? 'not available' : a.plan.summary.count ? plural(a.plan.summary.count, 'opportunity', 'opportunities') : 'nothing to add'; };
export function advisorPage() {
  const a = advice();
  return { title: 'Advisor', status: { text: a.error ? '' : advisorLine(get()).replace(/^./, c => c.toUpperCase()), ch: 18 }, actions: [] };
}

// Questions (lib/help-topics.mjs): each closed until asked. A topic holds its concept, where the app does something about it, and what this
// project's advice says of it: the same items and opportunities as the lists above, so the numbers cannot differ from the page's.
const POOLING = new Set(['heterogeneity', 'small-study', 'model', 'prediction-interval', 'meta-regression']);
let asked = '';   // the question the palette's "How to" row opened (lib/help-open.mjs)
export function openQuestion(id) { asked = id; }
const ROWS = 12;   // outcomes listed under one question; the rest are under "How each outcome is analysed"
function questionHtml(t, a, has) {
  const routes = routesFor(t, has).filter(c => c.route.select !== 'advisor');
  const mine = adviceFor(t.id, { opportunities: a.plan.opportunities });
  // a change review's primary pool is listed first: the same items as the page's "Change syntheses"
  const ch = a.change?.items ? [{ o: { id: a.change.id, label: a.change.label }, a: { advice: a.change } }] : [];
  const per = [...ch, ...a.outcomes].map(({ o, a: r }) => ({ o, items: adviceFor(t.id, { items: r.advice.items }).items })).filter(x => x.items.length);
  const said = i => [i.title, choiceText(i.choice) || (i.reasons || [])[0] || ''].filter(Boolean).join(': ');
  const here = [...mine.opportunities.map(x => uiRow({ attrs: { 'data-help-opp': x.id }, main: { html: esc(x.title), wrap: true, detail: [esc(adviceTag(x)), esc(x.gain?.text || ''), esc(costText(x))].filter(Boolean) } })),
    ...per.slice(0, ROWS).map(({ o, items }) => uiRow({ attrs: { 'data-help-outcome': o.id }, main: { html: esc(o.label || o.id), wrap: true, detail: items.map(i => esc(`${said(i)} (${adviceTag(i)})`)) } }))];
  return `${t.concept.map(c => `<p class="meta" data-help-concept>${esc(c)}</p>`).join('')}
    ${routes.length ? uiList({ id: `an-advisor-go-${t.id}`, cls: 'an-advisor-list', label: 'Where it is done', rows: routes.map((c, i) => uiRow({
      main: { html: uiLink({ label: c.label, icon: 'chevron-right', attrs: { 'data-help-go': `${t.id}:${i}` } }), detail: [esc(`${c.route.where}. ${c.detail}`)] } })) }) : ''}
    ${here.length ? uiList({ id: `an-advisor-here-${t.id}`, cls: 'an-advisor-list', label: 'In this project', rows: here }) : ''}
    ${per.length > ROWS ? `<p class="meta">${esc(`${per.length - ROWS} more under How each outcome is analyzed`)}</p>` : ''}`;
}

export function renderAdvisor(el, ctx, { has = {}, follow = null } = {}) {
  const base = advice();
  // a change review: its advice as known for this version of the project, else made now and the page drawn again with it
  const s = get(), wantsChange = !base.error && base.catalog.changePlan, known = wantsChange ? changeKnown(s) : null;
  const a = base.error ? base : { ...base, change: known || null };
  if (wantsChange && known === undefined) changeAdviceSoon(s, base.catalog.plan.registered).then(() => {
    if (el.isConnected === false || get() !== s || !el.querySelector('#an-advisor-change')) return;
    const y = el.scrollTop, open = [...el.querySelectorAll('details[open]')].map(d => d.id).filter(Boolean);
    renderAdvisor(el, ctx, { has, follow });
    for (const id of open) { const d = el.querySelector(`#${CSS.escape(id)}`); if (d) d.setAttribute('open', ''); }
    el.scrollTop = y;
  });
  if (a.error) { el.innerHTML = `<p class="note" role="status">${esc(`The advisor could not read this project: ${a.error}`)}</p>`; return; }
  // a project analyzed from its patient table alone (no outcome extracted from studies, no change synthesis) is not pooled: the questions about
  // pooling (heterogeneity, publication bias, the model, prediction intervals, meta-regression) are left out, not offered as if they applied
  const patientLevel = !!a.catalog.patients?.rows?.length && !a.outcomes.length && !wantsChange;
  const topics = HELP_TOPICS.filter(t => !(patientLevel && POOLING.has(t.id)));
  el.innerHTML = `${advisorHtml(a, { wantsChange, known, patientLevel, start: true })}
    <div class="an-section an-advisor" id="an-advisor-help"><h3>Questions</h3>
      ${topics.map(t => disclosure({ id: `an-advisor-q-${t.id}`, title: t.question, open: t.id === asked, body: questionHtml(t, a, has) })).join('')}</div>`;
  for (const b of el.querySelectorAll('[data-help-go]')) b.onclick = () => {
    const [id, i] = b.dataset.helpGo.split(':'), t = HELP_TOPICS.find(x => x.id === id);
    const c = t && routesFor(t, has).filter(x => x.route.select !== 'advisor')[Number(i)];
    if (c) follow?.(c.route);
  };
  for (const b of el.querySelectorAll('[data-advisor-explore]')) b.onclick = async () => {
    (await import('../lib/explore-view.mjs')).ask({ by: b.dataset.advisorExplore });
    follow?.({ view: 'syntheses', select: 'explore' });
  };
  // an analysis the patient table supports: opened on Datasets › Patient data, set up and not run
  for (const b of el.querySelectorAll('[data-advisor-start]')) b.onclick = async () => {
    const p = a.plan.opportunities.flatMap(x => x.proposals || []).find(x => x.id === b.dataset.advisorStart);
    if (!p) return;
    if ((await import('./datasets.mjs')).openProposal(p)) ctx.go('datasets');
  };
  if (asked) { el.querySelector(`#an-advisor-q-${asked}`)?.scrollIntoView({ block: 'start' }); asked = ''; }
}
