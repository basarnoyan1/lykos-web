// The Advisor's page (docs/Analysis_Advisor.md) as markup from its advice, apart from the project: the app's Analysis › Advisor
// (views/analysis-advisor.mjs) makes the advice from the open project, the Summary page from what its export made (lib/results-advisor.mjs,
// plan §4.15j "Advisor"), and both draw it here. `a` is { catalog: { plan: { registered, source }, changePlan }, plan: { summary,
// opportunities }, outcomes: [{ o: { id, label }, a: { advice } }], change }.
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_dates$plural as plural } from "../boot.mjs";
import { lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { adviceTag } from './advice-tag.mjs';

const COST_VERB = { contact: 'ask', retrieve: 'retrieve', check: 'read', 'km-ipd': 'digitise' };
export const costText = x => (x.cost?.studies ? `${plural(x.cost.studies, 'study', 'studies')} to ${COST_VERB[x.kind] || COST_VERB[x.id] || (x.kind === 'pool' && x.title.startsWith('Start') ? 'read' : 'extract')}` : '');
const n2 = x => (x == null || !Number.isFinite(x) ? '—' : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));
// what an advice item chose, in words: a detectable difference by its τ² scenarios, a test by name, else the choice itself
export const choiceText = c => (c == null ? '' : typeof c !== 'object' ? String(c)
  : c.moderate != null ? `detectable ${c.ratio ? `ratio ${n2(c.ratio.moderate)}` : n2(c.moderate)} at moderate τ² (none ${n2(c.ratio?.none ?? c.none)}, high ${n2(c.ratio?.high ?? c.high)})`
  : c.test ? String(c.test) : '');


/** The page's sections: what would help most, the change syntheses' advice (`known`: undefined while it is made, null when there are no rows), and each outcome's. */
export function advisorHtml(a, opts = {}) {
  // `known` given as undefined means the advice is still being made: only a call that names no `known` reads the advice's own
  const wantsChange = opts.wantsChange ?? !!a.catalog?.changePlan, known = 'known' in opts ? opts.known : a.change;
  const open = a.plan.opportunities.filter(x => x.status !== 'not-applicable'), shut = a.plan.opportunities.filter(x => x.status === 'not-applicable');
  // an opportunity: its name, then what it costs and gains in a few words; the patient table's opportunity lists its analyses instead, each a
  // press that opens it set up on Datasets (owner, 5 Dec 2026: one run-on line of methods, column codes and an explanation was unreadable)
  const oppRow = x => uiRow({ attrs: { 'data-advisor-opp': x.id },
    main: { html: esc(x.title), wrap: true, detail: [esc(adviceTag(x)), x.proposals ? '' : esc(x.gain?.text || ''), esc(costText(x)), x.proposals ? '' : esc((x.reasons || []).join(' '))].filter(Boolean) } });
  const startable = p => p.runner === 'dataset' && p.kind !== 'table1';
  const proposalRows = x => (x.proposals || []).filter(p => p.kind !== 'note' && p.kind !== 'table1').slice(0, 8).map(p => uiRow({ attrs: { 'data-advisor-proposal': p.id },
    main: { html: opts.start && startable(p) ? `<button type="button" class="tk-text" data-advisor-start="${esc(p.id)}" title="${esc((p.reasons || [])[0] || '')}">${esc(p.title)}</button>` : esc(p.title),
      detail: [adviceTag(p) === 'Data-driven' ? '' : esc(adviceTag(p))].filter(Boolean) } }));
  // the patient table's opportunity: one plain line, then its analyses, one a line
  const oppBlock = x => x.proposals ? `<p class="meta" data-advisor-opp="${esc(x.id)}">${esc([x.title, adviceTag(x) === 'Data-driven' ? '' : adviceTag(x)].filter(Boolean).join(', '))}</p>${uiList({ id: `an-advisor-proposals-${x.id}`, label: `Analyses of ${x.title}`, rows: proposalRows(x) })}`
    : '';
  const itemRow = i => uiRow({ attrs: { 'data-advisor-item': i.id },
    main: { html: esc(i.title), wrap: true, detail: [esc(adviceTag(i)), esc(choiceText(i.choice)), esc((i.reasons || []).join(' '))].filter(Boolean) } });
  // an item Explore can answer is a button that opens Explore on that question
  const changeRow = i => uiRow({ attrs: { 'data-advisor-item': i.id },
    main: { html: i.explore ? `<button type="button" class="tk-text" data-advisor-explore="${esc(i.explore.by)}">${esc(i.title)}</button>` : esc(i.title), wrap: true,
      detail: [esc(adviceTag(i)), esc(choiceText(i.choice)), esc((i.reasons || []).join(' '))].filter(Boolean) } });
  const planLine = a.catalog.plan.registered ? `Plan: ${a.catalog.plan.source}. Anything outside it is post hoc.` : '';
  const changeHtml = !wantsChange ? '' : `<div class="an-section an-advisor" id="an-advisor-change"><h3>Change syntheses</h3>
      ${a.change?.error ? `<p class="note" role="status">${esc(`The pooled rows could not be read: ${a.change.error}`)}</p>`
      : a.change ? `<p class="meta">${esc(`${a.change.label}: ${a.change.summary.text}`)}</p>
        ${uiList({ id: 'an-advisor-change-items', label: `Advice for ${a.change.label}`, rows: a.change.items.map(changeRow) })}`
      : known === null ? '<p class="meta">No rows to pool</p>' : '<p class="meta" role="status" data-advisor-wait>Reading the pooled rows</p>'}</div>`;
  // the count is in the title bar: the page says only the registered plan, if there is one
  const simple = open.filter(x => !x.proposals), withList = open.filter(x => x.proposals);
  return `<div class="an-section an-advisor" id="an-advisor-plan"><h3>What would help most</h3>
      ${planLine ? `<p class="meta">${esc(planLine)}</p>` : ''}
      ${simple.length || !withList.length ? uiList({ id: 'an-advisor-opps', label: 'Opportunities', rows: simple.map(oppRow), empty: '<p class="meta">Nothing to add</p>' }) : ''}
      ${withList.map(oppBlock).join('')}
      ${shut.length ? disclosure({ id: 'an-advisor-shut', title: 'Not applicable', count: shut.length, body: uiList({ id: 'an-advisor-na', label: 'Not applicable', rows: shut.map(oppRow) }) }) : ''}</div>
    ${changeHtml}
    ${(wantsChange || opts.patientLevel) && !a.outcomes.length ? '' : `<div class="an-section an-advisor" id="an-advisor-outcomes"><h3>How each outcome is analyzed</h3>
      ${a.outcomes.length ? a.outcomes.map(({ o, a: r }) => disclosure({ id: `an-advisor-o-${o.id}`, title: o.label || o.id, meta: r.advice.summary.text,
        body: uiList({ id: `an-advisor-items-${o.id}`, label: `Advice for ${o.label || o.id}`, rows: r.advice.items.map(itemRow) }) })).join('')
      : '<p class="meta">No outcome extracted from the studies yet</p>'}</div>`}`;
}
