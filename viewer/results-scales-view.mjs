// The Summary page's Scales (plan §4.15j, "Scales"): the app's Extraction › Scales page, read only, drawn from the snapshot's `scales`
// (lib/results-scales.mjs, made at export from the app's own scale modules): nothing is computed here. The list by indication, with each
// indication's usual scales that no study used; a scale's page (its facts, the review's decision and reason, what can enter the pool, its
// crosswalks and their sources, the arms on the scale's range, every arm's values, how one arm's SMCR was made, the outputs that name it);
// a study's scales on its page in Studies. `ctx` is the viewer's: { snap, nav, go, draw, titleBar, wireOpen, wireSearch }.
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$tableRegion as tableRegion, lib_ui_components$uiLink as uiLink, lib_ui_components$cueRegions as cueRegions } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$sanitizeSvg as sanitizeSvg, lib_html$emptyState as emptyState } from "../boot.mjs";
import { pagedList, wirePagedList, setListPage } from '../lib/paged-list.mjs';
import { scaleRangeSvg } from '../lib/scale-range-chart.mjs';

const plural = (n, w, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;
const has = (text, q) => !q || String(text || '').toLowerCase().includes(q.toLowerCase());
const cap = t => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '');
// a number as the app's Scales page writes it: two decimals at most, a true minus
const fmt = (x, d = 2) => (x == null || !Number.isFinite(Number(x)) ? '' : String(Math.round(Number(x) * 10 ** d) / 10 ** d).replace('-', '−'));
// an arm by its trial and label; its outcome only where the trial has more than one on the scale, by the outcome's words, never its slot id
// ("o3", UX review item 4)
let several = new Set();
const outcomeOf = a => (several.has(a.trial) ? a.outcome || a.slot : '');
const armName = a => `${a.trial}, ${a.label || a.arm || 'arm'}${outcomeOf(a) ? `, ${outcomeOf(a)}` : ''}`;
const pairsOf = rows => `<dl class="rv-pairs">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const NONE = 'No indication recorded';

/** The page's scales, or null when it holds none. */
export const scalesData = snap => (snap.scales?.list?.length ? snap.scales : null);
const scaleOf = (snap, code) => snap.scales?.list.find(x => x.code === code) || null;

// the filters, as the Studies tab has them: one Filter menu, a submenu a filter of the values the scales hold, with how many hold each
const FILTERS = [
  ['ind', 'Indication', x => (x.byIndication.length ? x.byIndication.map(i => i.label) : [NONE]), 'Any indication'],
  ['dom', 'Measures', x => [cap(x.domain) || 'Not stated'], 'Anything measured'],
  ['use', 'In the analyses', x => [cap(x.words)], 'Any use'],
];

// each scale's values for each filter, read once: the page's scales do not change
const facets = new WeakMap();
const facetsOf = S => { if (!facets.has(S)) facets.set(S, new Map(S.list.map(x => [x.code, Object.fromEntries(FILTERS.map(([k, , values]) => [k, new Set(values(x))]))]))); return facets.get(S); };

/** The list: the scales by indication (a scale in each indication it serves), the usual scales no study used, how an SMCR is made. */
export function scalesPage(page, ctx) {
  const { snap, nav } = ctx, S = scalesData(snap);
  if (!S) { ctx.titleBar({ title: 'Scales' }); page.innerHTML = emptyState({ icon: 'outputs', title: 'No outcome is coded to a scale' }); return; }
  const sf = nav.scf ||= {}, q = nav.q.scales || '';
  const F = facetsOf(S);
  const passes = (x, skip = '') => has(`${x.label} ${x.name} ${x.domain} ${x.byIndication.map(i => i.label).join(' ')}`, q)
    && FILTERS.every(([k]) => k === skip || !sf[k] || F.get(x.code)[k].has(sf[k]));
  const list = S.list.filter(x => passes(x)), active = FILTERS.filter(([k]) => sf[k]).length + (q ? 1 : 0);
  const choices = ([k, label, , any]) => {
    const n = new Map(); for (const x of S.list.filter(y => passes(y, k))) for (const v of F.get(x.code)[k]) n.set(v, (n.get(v) || 0) + 1);
    if (sf[k] && !n.has(sf[k])) n.set(sf[k], 0);
    return { key: k, label, any, value: sf[k] || '', choices: [...n.keys()].sort((a, b) => a.localeCompare(b)).map(v => [v, n.get(v)]) };
  };
  const turn = () => setListPage('rv-scales', 1);
  const filter = ctx.facetFilter('rv-scf-menu', FILTERS.map(choices), (k, v) => { sf[k] = v; turn(); ctx.draw(); });
  // by indication: the indication's own studies and arms of the scale; most studies first
  const entries = list.flatMap(x => (x.byIndication.length ? x.byIndication : [{ label: NONE, studies: 0, arms: 0 }]).filter(i => !sf.ind || i.label === sf.ind).map(i => ({ x, i })))
    .sort((a, b) => (a.i.label === NONE) - (b.i.label === NONE) || a.i.label.localeCompare(b.i.label) || b.i.studies - a.i.studies || a.x.label.localeCompare(b.x.label));
  const shown = pagedList('rv-scales', entries, { label: 'scales', size: 25 });
  const row = ({ x, i }) => uiRow({ attrs: { 'data-rv-scale': x.code, tabindex: '0' }, main: { html: `<span class="rv-row-title">${esc(x.label)}</span>`,
    detail: [x.name && x.name !== x.label ? x.name : '', [x.range, x.direction].filter(Boolean).join(', '), x.role].map(esc) },
    cells: [{ col: 'n', kind: 'text', ch: 18, html: esc(`${plural(i.studies, 'study', 'studies')}, ${plural(i.arms, 'arm')}`) }] });
  const groups = [...new Set(shown.items.map(e => e.i.label))].map(g => [g, shown.items.filter(e => e.i.label === g)]);
  const count = g => entries.filter(e => e.i.label === g).length;
  const body = groups.map(([g, es]) => `<section class="rv-group"><h2>${esc(g)}<span class="meta"> ${count(g)}</span></h2>`
    + uiList({ id: `rv-scale-list-${g.replace(/\W+/g, '-')}`, label: `Scales of ${g}`, cols: ['n'], rows: es.map(row) }) + '</section>').join('');
  // each indication's usual scales that no study used (the registry's indications the review reaches)
  const unused = S.unused.length && !active ? `<section class="rv-group"><h2>Usual scales no study used</h2>${pairsOf(S.unused.map(u => [u.indication.label,
    u.scales.map(y => `<span title="${esc(y.title)}">${esc(y.label)}</span>`).join(', ')]))}</section>` : '';
  const uncoded = S.uncoded.length && !active ? disclosure({ title: 'Studies with outcomes not coded to a scale', count: S.uncoded.length,
    body: uiList({ id: 'rv-scale-uncoded', label: 'Studies with uncoded outcomes', rows: S.uncoded.map(id => ctx.studyOf(id)).filter(Boolean)
      .sort((a, b) => String(a.label).localeCompare(String(b.label))).map(s => uiRow({ attrs: { 'data-open-study': s.id, tabindex: '0' }, main: { html: `<span class="rv-row-title">${esc(s.label)}</span>`, detail: [s.title].map(esc) } })) }) }) : '';
  const rule = S.formula.length && !active ? disclosure({ title: 'How the SMCR is calculated', body: ruleHtml(S) }) : '';
  ctx.titleBar({ title: 'Scales', status: active ? `${list.length} of ${plural(S.list.length, 'scale')}` : plural(S.list.length, 'scale') });
  page.innerHTML = uiBar({ kind: 'tools', label: 'Find scales', filters: [{ type: 'search', id: 'rv-q-scales', label: 'Filter scales', placeholder: 'Filter scales', value: q }],
    actions: [filter.act, ctx.clearAct('rv-scf-clear', active)] })
    + (list.length ? body + shown.pager + unused + rule + uncoded : emptyState({ icon: 'search', title: 'No scale matches', detail: 'Clear a filter to see more scales' }));
  ctx.wireSearch(page, 'rv-q-scales', v => { nav.q.scales = v; turn(); });
  filter.wire(page);
  page.querySelector('#rv-scf-clear').onclick = () => { nav.scf = {}; nav.q.scales = ''; turn(); ctx.draw(); };
  wirePagedList(page, 'rv-scales', () => { ctx.draw(); ctx.toTop(); });
  ctx.wireOpen(page, '[data-rv-scale]', el => ctx.go('scales', { scale: el.dataset.rvScale }));
  ctx.wireOpen(page, '[data-open-study]', el => ctx.go('studies', { study: el.dataset.openStudy }));
}

/** The rule: the formula and the choices the analysis makes. */
function ruleHtml(S) {
  return `<dl class="props sc-formula">${S.formula.map((f, i) => `<dt>${i ? '' : 'Formula'}</dt><dd>${esc(f)}</dd>`).join('')}</dl><ul class="sc-rules">${S.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>`;
}

/** A scale's page: what it is, what the review does with it, its crosswalks, its arms on its range and in a table, one arm's SMCR, where it is named. */
export function scalePage(page, ctx) {
  const { snap, nav } = ctx, S = scalesData(snap), x = S && scaleOf(snap, nav.scale);
  if (!x) { nav.scale = null; ctx.draw(); return; }
  const arms = x.studyArms.flatMap(st => st.arms.map(i => S.arms[i]));
  const slots = new Map(); for (const a of arms) slots.set(a.trial, new Set([...(slots.get(a.trial) || []), a.slot]));
  several = new Set([...slots].filter(([, v]) => v.size > 1).map(([k]) => k));
  // the arm whose working shows: the one chosen, else the first in the primary pool, else the first with an SMCR
  const chosen = arms.find(a => a.key === nav.arm) || arms.find(a => a.primary) || arms.find(a => a.result) || arms[0] || null;
  ctx.titleBar({ title: x.label, back: { label: 'Scales', run: () => ctx.go('scales') }, status: plural(x.studies, 'study', 'studies') });
  const facts = [['Measures', esc(cap(x.domain))], ['Range', esc(x.range)], ['Direction', esc(cap(x.direction))], ['Rater', esc(cap(x.rater))], ['Source', esc(x.source)],
    ['Indications', esc(x.byIndication.map(i => `${i.label} (${plural(i.studies, 'study', 'studies')})`).join(', '))]].filter(([, v]) => v);
  const use = [['Decision', esc(`${cap(x.words)}${x.at ? `, ${x.at}` : ''}`)], ['Reason', esc(x.why)], ['In the analyses', esc(x.role)], ['Can enter the pool', esc(x.readiness.replace(/^Can enter the pool: /, ''))]].filter(([, v]) => v);
  const doi = c => (c.doi ? ` <a href="${esc(`https://doi.org/${encodeURI(c.doi)}`)}" target="_blank" rel="noopener noreferrer">${esc(c.doi)}</a>` : '');
  const walks = x.crosswalks.map(c => `<h3>${esc(`${c.label}: to ${c.toLabel}`)}${c.chosen ? '<span class="meta">, used by the decision</span>' : ''}</h3>`
    + pairsOf([['Method', esc(cap(c.method))], ['State', esc(c.state)], ['Source', `${esc(c.citation)}${doi(c)}`], ['Read from', esc([c.table, c.checked && `checked ${c.checked}`].filter(Boolean).join(', '))], ['Note', esc(c.note)]].filter(([, v]) => v))).join('');
  const cell = v => `<td class="num">${esc(fmt(v))}</td>`;
  const rows = arms.map(a => `<tr data-rv-arm="${esc(a.key)}" tabindex="0"${a === chosen ? ' aria-current="true"' : ''}><th scope="row">${esc(armName(a))}</th>${cell(a.baseline)}${cell(a.sd)}${cell(a.end)}${cell(a.change)}`
    + `<td class="num">${a.n != null ? esc(String(a.n)) : ''}</td>${cell(a.yi)}<td>${esc(a.standing)}</td></tr>`).join('');
  const table = arms.length ? tableRegion({ label: `Arms measured with ${x.label}`, sticky: true, html: `<table class="out-table sc-arms"><thead><tr><th scope="col">Arm</th><th scope="col" class="num">Baseline</th>`
    + `<th scope="col" class="num">SD</th><th scope="col" class="num">End</th><th scope="col" class="num">Change</th><th scope="col" class="num">n</th><th scope="col" class="num">SMCR</th><th scope="col">Primary pool</th></tr></thead><tbody>${rows}</tbody></table>` }) : '<p class="meta">No arms</p>';
  const onScale = arms.filter(a => a.role === 'sham' && Number.isFinite(a.baseline));
  const used = x.outputs.map(ctx.outputOf).filter(Boolean);
  page.innerHTML = `<div class="rv-doc rv-study"><h2 class="rv-study-title">${esc(x.name && x.name !== x.label ? `${x.label}: ${x.name}` : x.label)}</h2>${pairsOf(facts)}`
    + `<h2>In the analyses</h2>${pairsOf(use)}`
    + (walks ? `<h2>Crosswalks</h2>${walks}` : '')
    + `<h2>Sham arms on the scale</h2>${onScale.length ? '<figure class="chart-fig"><div class="sc-forest chart-svg" data-rv-range></div></figure>' : '<p class="meta">No baseline means</p>'}`
    + `<h2>Studies and values<span class="meta"> ${plural(x.studyArms.length, 'study', 'studies')}</span></h2><div class="rv-wide">${table}</div>`
    + (chosen ? workingHtml(S, chosen, x) : '')
    + (used.length ? `<h2>Tables and figures that name it</h2>${uiList({ id: 'rv-scale-uses', label: `Outputs that name ${x.label}`, rows: used.map(o => uiRow({ attrs: { 'data-open-output': o.id, tabindex: '0' },
      main: { html: `<span class="rv-row-title">${o.place?.label ? `${esc(o.place.label)}. ` : ''}${esc(o.title)}</span>` } })) })}` : '')
    + '</div>';
  cueRegions(page);
  // the range: each sham arm from its baseline (its SD a thin band) to its end, on the scale's whole range; a press shows the arm's working
  const host = page.querySelector('[data-rv-range]');
  if (host) {
    const paint = () => { const w = Math.round(host.clientWidth); if (!w || w === host._w) return; host._w = w;
      host.innerHTML = sanitizeSvg(scaleRangeSvg({ label: x.label, min: x.min, max: x.max, higher: x.higher }, onScale.map(a => ({ label: [a.trial, outcomeOf(a)].filter(Boolean).join(', '), baseline: a.baseline, sd: a.sd,
        end: Number.isFinite(a.end) ? a.end : null, attrs: { 'data-rv-arm': a.key } })), { width: w })); };
    watchWidth(host, paint, { now: true }); paint();
  }
  const pick = key => { nav.arm = key; ctx.draw(); page.querySelector('#rv-working')?.scrollIntoView({ block: 'start' }); };
  // on the page's own column, drawn anew each time (the page's element stays, and would gather a listener a draw)
  const doc = page.querySelector('.rv-doc');
  doc.addEventListener('click', e => { const el = e.target.closest?.('[data-rv-arm]'); if (el) pick(el.getAttribute('data-rv-arm')); });
  doc.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const el = e.target.closest?.('[data-rv-arm]'); if (el) { e.preventDefault(); pick(el.getAttribute('data-rv-arm')); } });
  ctx.wireOpen(page, '[data-open-output]', el => ctx.go('outputs', { output: el.dataset.openOutput }));
  page.querySelectorAll('[data-open-study]').forEach(b => { b.onclick = () => ctx.go('studies', { study: b.dataset.openStudy }); });
}

/** How one arm's SMCR was made (lib/scale-guide.mjs smcrWorking, as the export read it): the inputs with the cell each came from, the
 *  result the run pools, the rules, the plan's sets that choose otherwise, and for a converted scale its crosswalk and source. */
function workingHtml(S, a, x) {
  const value = (id, v) => (id === 'Direction' ? (v === -1 ? '−1' : v === 1 ? '+1' : 'Not known') : v == null ? 'None' : fmt(v, 4));
  const inputs = pairsOf(a.inputs.map((p, i) => [S.inputs[i], `<strong>${esc(value(S.inputs[i], p.v))}</strong><span class="meta rv-how">${esc(cap(p.how))}${p.cell ? `. As extracted: ${esc(p.cell)}` : ''}</span>`]));
  const res = a.result ? `SMCR ${fmt(a.result.yi)}${a.result.J != null ? `; J ${fmt(a.result.J, 4)}` : ''}; variance ${fmt(a.result.vi, 4)}` : 'No SMCR: an input is missing';
  const alts = a.alts.map(y => `<tr><th scope="row">${esc(y.c)}</th><td>${esc(S.sets[y.c] || y.c)}</td><td class="num">${esc('v' in y ? (y.v == null ? 'none' : fmt(y.v)) : y.k ? 'kept' : 'left out')}</td></tr>`).join('');
  const c = a.crosswalk;
  const walk = !c ? '' : `<h3>${esc(`Converted to ${c.toLabel}${c.label ? ` by ${c.label}` : ''}`)}</h3>${pairsOf([
    ...(c.formula ? [['Formula', esc(c.formula)], ['On the new scale', esc(`Change ${fmt(c.change)}, baseline SD ${fmt(c.sd)}; SMCR ${fmt(c.yi)}, variance ${fmt(c.vi, 4)}`)], ['Assumes', esc(c.assumptions.join('; '))]]
      : [['Not converted', esc(cap(c.reason))]]),
    ['State', esc(c.state)], ['Source', esc(c.citation)]].filter(([, v]) => v))}`;
  return `<h2 id="rv-working">How this SMCR was made<span class="meta"> ${esc(armName(a))}</span></h2>`
    + `<dl class="props sc-formula">${S.formula.map((f, i) => `<dt>${i ? '' : 'Formula'}</dt><dd>${esc(f)}</dd>`).join('')}</dl>${inputs}`
    + `<p class="sc-result">${esc(res)}. ${esc(a.standing)}</p>`
    + walk
    + `<ul class="sc-rules">${S.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>`
    + (alts ? `<h3>In the sets that choose otherwise</h3><table class="sc-ind sc-alts"><tbody>${alts}</tbody></table>` : '')
    + `<p>${uiLink({ label: `Open ${a.trial} in Studies`, attrs: { 'data-open-study': a.study } })}</p>`;
}

/** A study's scales on its page in Studies: each outcome's scale and its sham arms' SMCR, the one in the primary pool in bold; a press opens the scale with the arm. */
export function studyScalesHtml(snap, studyId) {
  const S = scalesData(snap), outs = S?.byStudy?.[studyId] || [];
  const rows = outs.flatMap(o => o.arms.map(i => S.arms[i]).filter(a => a.role === 'sham').map(a => {
    const x = scaleOf(snap, o.instrument), label = x?.label || o.instrument || 'Not coded to a scale';
    return uiRow({ ...(x ? { attrs: { 'data-rv-scale-arm': a.key, 'data-rv-of': x.code, tabindex: '0' } } : {}),
      main: { html: o.primary && a.primary ? `<strong>${esc(label)}</strong>` : esc(label), detail: [o.outcome, a.yi != null ? `SMCR ${fmt(a.yi)}` : 'No SMCR', a.standing].map(esc), wrap: true } });
  }));
  return rows.length ? uiList({ id: 'rv-study-scales', label: 'Scales of the study', rows }) : '';
}
/** Wires a study page's scales: a row opens its scale's page with its arm's working. */
export function wireStudyScales(page, ctx) {
  ctx.wireOpen(page, '[data-rv-scale-arm]', el => ctx.go('scales', { scale: el.dataset.rvOf, arm: el.dataset.rvScaleArm }));
}
/** The scales that name an output (the snapshot's list), as links for its page. */
export function outputScalesHtml(snap, outputId) {
  const xs = scalesData(snap)?.list.filter(x => x.outputs.includes(outputId)) || [];
  return xs.length ? `<p class="meta">Scales: ${xs.map(x => uiLink({ label: x.label, attrs: { 'data-rv-open-scale': x.code } })).join(', ')}</p>` : '';
}
