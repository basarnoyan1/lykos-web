import { showPooledPower } from '../lib/analysis-power.mjs';
// Analysis: metafor through the vendored WebR engine. Inputs come only from
// accepted extraction values, never retyped (plan I1, J7).
import { offeredIn } from '../lib/column-choice.mjs';
import { saveAnalysis } from '../lib/i2-q.mjs';
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { linkedResultParagraph } from '../lib/helpers.mjs';
import { lib_html$proposalBox as proposalBox, lib_html$esc as esc, lib_html$emptyState as emptyState, lib_html$autoGrow as autoGrow } from "../boot.mjs";
import { lib_manuscript$blankBlock as blankBlock, lib_manuscript$resultTokens as resultTokens } from "../boot.mjs";
import { results as allResults } from '../lib/results.mjs';
import { store$get as get, store$update as update, store$projectGeneration as projectGeneration, store$getVersion as getVersion, store$inUpdate as inUpdate } from "../boot.mjs";
import { readSidecar } from '../lib/figure-sidecar.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import { lib_fields$fields as fields, lib_fields$fieldById as fieldById, lib_fields$moderatorCandidates as moderatorCandidates, lib_fields$setManualValue as setManualValue, lib_fields$isLocked as isLocked } from "../boot.mjs";
import { runR } from '../lib/r.mjs';
import { lib_ipd$survivalRows as survivalRows, lib_ipd$roleColumn as roleColumn, lib_ipd$columns as ipdColumns, lib_ipd$caseRows as caseRows } from "../boot.mjs";
import { describe, medianIQR, rangeOf, countPct, testP, num } from '../lib/describe.mjs';
import { renderSurvival, survivalPage } from './analysis-survival.mjs';
import { figurePanel, showFigure, downloadCsv } from '../lib/figure.mjs';
import { mountForest, mountFunnel, hasFunnel, forestData } from '../lib/forest-page.mjs';
import { funnelInputs } from '../lib/diagnostics.mjs';
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiNotice as uiNotice, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$inspectorActions as inspectorActions, lib_ui_actions$menuAnchor as menuAnchor } from "../boot.mjs";
import { lib_dates$plural as plural, lib_dates$day as dayLabel } from "../boot.mjs";
import { registeredAnalysis, mountRegisteredAnalysis, openRunResults } from './analysis-registered.mjs';
import { lib_ui_components$sentenceLabel as sentenceLabel } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { studyCell } from '../lib/bib.mjs';
import { wireStudies, openStudy } from '../lib/study-navigation.mjs';
import { pooledInputs, pooledInputStatus, zeroEvents, poolEligible, cacheEligibleBy } from '../lib/analysis-inputs.mjs';
// the studies a pooled effect is run on are worked out once per version of the open project (lib/analysis-inputs.mjs)
cacheEligibleBy(s => (s === get() && !inUpdate() ? getVersion() : null));   // never inside an update, whose changes have no version yet
// the studies × inputs grid, typed in place as Extraction's cells are (./analysis-grid.mjs, lib/input-grid.mjs)
import { inputSheet, wireGrid, gridMessage } from './analysis-grid.mjs';
import { differLine, subgroupTable, pNumber } from '../lib/analysis-tables.mjs';
import { wireDataTables, sigOf, sigMark } from '../lib/data-table.mjs';
import { gridApplies } from '../lib/input-grid.mjs';
import { notUsed } from '../lib/paper-use.mjs';
import { lib_effect_measures$MEASURES as MEASURES, lib_effect_measures$measureOf as measureOf, lib_effect_measures$inputFields as inputFields, lib_effect_measures$isRatio as isRatio, lib_effect_measures$effectName as effectName } from "../boot.mjs";
import { reportedEffect } from '../lib/reported-effects.mjs';
import { lib_workflow$patientDataEnabled as patientDataEnabled, lib_workflow$researchType as researchType } from "../boot.mjs";
import { lib_research_types$isPrimaryType as isPrimaryType } from "../boot.mjs";
import { lib_outcomes$PRIMARY as PRIMARY, lib_outcomes$outcomes as outcomes, lib_outcomes$shownOutcomes as shownOutcomes, lib_outcomes$outcomeById as outcomeById, lib_outcomes$fieldFor as fieldFor, lib_outcomes$analysisOf as analysisOf, lib_outcomes$setOutcomeMeasure as setOutcomeMeasure, lib_outcomes$resultPrefix as resultPrefix, lib_outcomes$setOutcomeHidden as setOutcomeHidden, lib_outcomes$setOutcomeDefinition as setOutcomeDefinition, lib_outcomes$timepointsOf as timepointsOf, lib_outcomes$slotId as slotId, lib_outcomes$parseSlot as parseSlot, lib_outcomes$splitField as splitField, lib_outcomes$timepointLabel as timepointLabel, lib_outcomes$addTimepoint as addTimepoint, lib_outcomes$renameTimepoint as renameTimepoint, lib_outcomes$removeTimepoint as removeTimepoint, lib_outcomes$FIRST_TP as FIRST_TP, lib_outcomes$duplicateOutcomes as duplicateOutcomes, lib_outcomes$removeOutcome as removeOutcome } from "../boot.mjs";

import { ensureLinked, addOutcomeNamed, renameEverywhere, removeEverywhere, usesOf, setOutcomeFacts, priorityOf, benefitOf, PRIORITIES, BENEFIT, swimInUse } from '../lib/outcome-links.mjs';
import { certainty } from '../lib/grade.mjs';
// evidence features: studies with several treated arms (lib/multi-arm.mjs)
import { lib_multi_arm$multiArmOf as multiArmOf, lib_multi_arm$armsApply as armsApply, lib_multi_arm$canSplit as canSplit, lib_multi_arm$handlingOf as handlingOf, lib_multi_arm$setArms as setArms, lib_multi_arm$setHandling as setHandling } from "../boot.mjs";
import { lib_screen$studies as includedStudies } from "../boot.mjs";
import { lib_dialog$ask as ask, lib_dialog$confirmAsk as confirmAsk } from "../boot.mjs";
import { sensitivityPanels, wireSensitivity } from '../lib/sensitivity.mjs';
import { chartableColumns, patientColumnChart } from '../lib/charts.mjs';
import * as proportions from './analysis-proportions.mjs';
// two arms compared from a table's text (lib/contrast-counts.mjs): its own page, the pairwise engine's model
import * as comparative from './analysis-comparative.mjs';
import { isContrast } from '../lib/contrast-counts.mjs';
import { extrasHtml, mountExtras, extraSection, trackSections, tablesFor } from './analysis-extras.mjs';
import { renderTools, toolsLine, toolsPage, openCalculator } from './analysis-tools.mjs';
import { renderPropensity, propensityPage } from './propensity-analysis.mjs';
import { hasSaved, savedLine, savedPage, renderSaved, savedInspect } from './analysis-saved.mjs';
import { advisorLine, advisorPage, renderAdvisor, openQuestion } from './analysis-advisor.mjs';
import { rerenderForm } from '../lib/form-rerender.mjs';
import { analysisRunGuard } from '../lib/analysis-run-guard.mjs';
import { pairwisePlan, pairwiseR, pairwiseFromR } from '../lib/pooled-plan.mjs';
import { INFERENCE, PREDICTION, isHK, revmanDifferences, heterogeneityRows, FT_WARNING, methodsUsed, moderatorStat } from '../lib/heterogeneity.mjs';
import { extrasMethods } from '../lib/extras-methods.mjs';
// synthesis without meta-analysis is listed here too, beside the outcomes it stands in for: the same page and state as Certainty's
import { SWIM, extraItems, extraFocus, swimPageSpec, renderSwim, swimInspect } from './certainty-extra.mjs';
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';
import { lib_cells$patientCountOf as patientCountOf, lib_cells$cellsOf as cellsOf, lib_cells$addressOf as addressOf } from "../boot.mjs";

export const usesDocument = true;
/** What the assistant is told about this view: the last pooled result, with its numbers. */

// the forest's style tokens from the project's figure-style sidecar (`.lykos/figure-style.json`), read once per project
let forestStyleCache = null;
async function forestStyleOf() {
  const key = get().project?.id || '';
  const side = await readSidecar('style');
  const tokens = figureTokens(side.doc, { medium: 'screen', chart: 'forest' });
  forestStyleCache = { key, tokens };
  return tokens;
}

export function assistContext() {
  const s = get(), list = outcomes(s).map(o => [o, analysisOf(s, o.id)]).filter(([, a]) => a);
  const ps=(s.propensityAnalyses || []).at(-1);
  const propensity=ps?`Propensity design: ${ps.method}; ${ps.nRetained} retained; treated/control ESS ${ps.groups.treated.ess.toFixed(1)}/${ps.groups.control.ess.toFixed(1)}; no outcome inference`:'';
  if (!list.length) return propensity || 'Analysis: no pooled result yet';
  const f = x => Number(x).toFixed(2);
  return list.map(([o, a]) => `${outcomes(s).length > 1 ? `${o.name}: ` : ''}Pooled ${a.measure} (${a.method}${a.test === 'knha' ? ', Hartung–Knapp' : ''}, k = ${a.k}): ${f(a.estimate)} [${f(a.lo)}, ${f(a.hi)}]; I² ${Number(a.i2).toFixed(1)}%; τ² ${Number(a.tau2).toFixed(4)}; Q ${f(a.q)} p ${Number(a.qp).toFixed(3)}` +
    (a.pi_lo != null ? `; 95% prediction interval ${f(a.pi_lo)} to ${f(a.pi_hi)}` : '') +
    (a.egger_z != null ? `; Egger z ${f(a.egger_z)} p ${Number(a.egger_p).toFixed(3)}` : '') + `; studies: ${(a.labels || []).join(', ')}`).join('\n')+(propensity?`\n${propensity}`:'');
}
export const meta = { title: 'Analysis', icon: 'analysis' };
export const count = (...a) => REGISTRY.analysis.count(...a);



// Random-effects estimators of τ², and the common-effect (inverse-variance,
// τ² fixed at 0) model, as metafor names them.
const ESTIMATORS = [['REML', 'Random effects (REML)'], ['DL', 'Random effects (DerSimonian–Laird)'], ['EE', 'Common effect']];
// Rare-event models for binary outcomes, from metafor: Mantel–Haenszel
// (rma.mh; risk ratio, odds ratio, risk difference, and the incidence rate
// ratio) and Peto's one-step odds ratio (rma.peto). Both are common-effect
// models that pool the counts without a continuity correction.
const RARE = [['MH', 'Common effect (Mantel–Haenszel)'], ['PETO', 'Common effect (Peto odds ratio)']];
const rareOffered = measure => [...(['RR', 'OR', 'RD', 'IRR'].includes(measure) ? [RARE[0]] : []), ...(measure === 'OR' ? [RARE[1]] : [])];
// the binomial–normal mixed model, for single-group proportions (needs lme4, fetched when it is chosen)
const GLMM = ['GLMM', 'Generalised linear mixed model'];
const estimatorsFor = measure => [...ESTIMATORS, ...rareOffered(measure), ...(measure === 'PR' ? [GLMM] : [])];
/** A method the measure can use: a rare-event model the measure does not take falls back to REML. */
const methodFor = (measure, method) => (estimatorsFor(measure).some(([id]) => id === method) ? method : 'REML');
const isRare = method => method === 'MH' || method === 'PETO';
const isGlmm = method => method === 'GLMM';
// How the pooled estimate's interval and the prediction interval are formed
// (lib/heterogeneity.mjs): normal, Hartung–Knapp, or Hartung–Knapp with metafor's guard.
let descCol = null;      // the patient-data column whose distribution is drawn
let mode = '';   // chosen on first paint: the cited run, else saved analyses (plan v1), else the first offered
// Patient-level analyses exist only with patient data; a case series has no
// studies to pool. The list and the open analysis follow the project.
// a run the project's own scripts made and registered (views/analysis-registered.mjs) comes first: it is the review's analysis
// Only what this project can use (owner, 21 Nov 2026: "random irrelevant unnecessary analyses", of Propensity adjustment and two outcomes
// "Not set up" beside a review's cited run). Propensity adjustment needs patient-level data: a primary study's dataset, patients or
// a run of it, not the result tables a review keeps as datasets. Beside a cited run, an outcome nobody set up or ran and a
// synthesis without meta-analysis nobody uses are not offered: the run is the review's analysis (Add outcome still makes one).
const offered = s => {
  const reg = registeredAnalysis(s), type = researchType(s).id, primary = isPrimaryType(type), patients = patientDataEnabled(s);
  const pooled = shownOutcomes(s).filter(o => !reg || setUp(s, o) || analysisOf(s, o.id)).map(o => pairwiseId(o.id));
  return [...(reg ? ['registered'] : []), ...(patients ? ['survival', 'describe'] : []),
    ...(((primary || patients) && (s.datasets || []).length) || patientCountOf(s) || (s.propensityAnalyses || []).length ? ['propensity'] : []),
    ...(type === 'case-series' ? [] : primary ? ['tools'] : [...pooled, ...(!reg || swimInUse(s) ? [SWIM] : []), 'advisor', 'tools']),
    ...(hasSaved(s) ? ['saved'] : [])];
};
// One analysis and nothing to choose between needs no list (owner, 21 Nov 2026: "do we really need a left panel here?", of a pane that
// held Cited run and Calculators): the pane is left out (list.hideEmpty), Calculators opens from the page's More and has Back.
const lone = s => offered(s).filter(k => k !== 'tools' && k !== 'advisor').length <= 1;
// One pooled effect per outcome: 'pairwise' is the primary, 'pairwise:<id>' the others.
const pairwiseId = id => (id === PRIMARY ? 'pairwise' : `pairwise:${id}`);
const outcomeOf = () => (mode.startsWith('pairwise:') ? mode.slice(9) : PRIMARY);
// The timepoint shown per outcome (plan G3); the slot is the outcome at that timepoint.
const tpBy = {};
const tpOf = (s = get()) => { const list = timepointsOf(s, outcomeOf()), t = tpBy[outcomeOf()]; return list.some(x => x.id === t) ? t : list[0].id; };
const slotOf = (s = get()) => slotId(outcomeOf(), tpOf(s));
const isPairwise = () => mode === 'pairwise' || mode.startsWith('pairwise:');
const current = s => { const o = offered(s);
  if (!mode && o.length) mode = o.includes('registered') ? 'registered' : o.includes('saved') ? 'saved' : o[0];
  else if (o.length && !o.includes(mode)) mode = o[0];
  return mode; };
/** The cited run first (a manuscript's number opens its run here, views/manuscript-reader.mjs). */
export function focusRegistered() { mode = 'registered'; }
export function focusResult(key) {
  const m = /^pooled\.(?:(o[a-z0-9]+)\.)?(?:(t\d+)\.)?/.exec(key);
  mode = /^(?:survival|cox)\./.test(key) ? 'survival' : m?.[1] ? `pairwise:${m[1]}` : 'pairwise';
  if (m?.[2]) tpBy[m[1] || PRIMARY] = m[2];
}

/**
 * What the view shows, for model actions (lib/aid.mjs): which analysis, and
 * its latest result when one has been run. `mode` tells an action which saved
 * result the person is looking at.
 */
export function focus() {
  const s = get();
  if (isPairwise()) { const o = outcomeById(s, outcomeOf()), a = analysisOf(s, slotOf(s)), at = timepointLabel(s, slotOf(s));
    return { kind: 'analysis', mode, label: `Pooled effect: ${o.name}${at ? `, ${at}` : ''}`, detail: a ? `${a.measure} ${Number(a.estimate).toFixed(2)} [${Number(a.lo).toFixed(2)}, ${Number(a.hi).toFixed(2)}], k = ${a.k}` : 'not run' }; }
  if (mode === 'describe') return { kind: 'analysis', mode, label: 'Descriptives', detail: `${caseRows().length} patients` };
  if (mode === 'propensity') return {kind:'analysis',mode,label:'Propensity adjustment',detail:`${(s.propensityAnalyses || []).length} kept designs`};
  if (mode === 'tools') return { kind: 'analysis', mode, label: 'Calculators', detail: toolsLine().toLowerCase() };
  if (mode === 'advisor') return { kind: 'analysis', mode, label: 'Advisor', detail: advisorLine(s) };
  if (mode === SWIM) return extraFocus(SWIM);
  if (mode === 'saved') return { kind: 'analysis', mode, label: 'Saved analyses', detail: savedLine(s) };
  if (mode === 'registered') { const r = registeredAnalysis(s); return { kind: 'analysis', mode, label: 'Cited run', detail: `${r.file}: ${(r.sections || []).join('; ')}` }; }
  const r = s.survival;
  const cox = r?.cox ? arr(r.cox.terms).map((t, i) => `${t} HR ${Number(arr(r.cox.hr)[i]).toFixed(3)}`).join(', ') : '';
  return { kind: 'analysis', mode, label: 'Time to event', detail: r?.km
    ? [`${r.n} patients, ${r.events} events`, arr(r.km.groups).length > 1 ? `log-rank p ${pval(Number(r.km.logrankP))}` : '', cox].filter(Boolean).join('; ')
    : 'not run' };
}

// ---- list · detail · inspector ----------------------------------------------
// The items are the analyses. The detail is the selected one: its inputs and its
// results; its name, Run and input download are the title bar's (page()).
// Model settings and the secondary statistics of a pooled result go to the
// inspector; the pooled estimate stays in the detail.
const MODES = [['survival', 'Time to event'], ['describe', 'Descriptives'], ['pairwise', 'Pooled effect'], ['propensity','Propensity adjustment']];
const day = at => (at ? dayLabel(at) : '');   // "28 Sep", as the app writes dates
const needed = () => inputFields(opt('measure')).map(f => fieldFor(f, slotOf()));
// A field's name as the person reads it: the field's own label, else the standard name of the input, never the id.
const INPUT_LABELS = { events_t: 'Events, treated', n_t: 'N, treated', events_c: 'Events, control', n_c: 'N, control', mean_t: 'Mean, treated', sd_t: 'SD, treated', mean_c: 'Mean, control', sd_c: 'SD, control',
  time_t: 'Person-time, treated', time_c: 'Person-time, control', hr: 'Hazard ratio', hr_lo: 'Hazard ratio, lower', hr_hi: 'Hazard ratio, upper', events: 'Events', n: 'N', mean: 'Mean', sd: 'SD', r: 'Correlation',
  effect_estimate: 'Estimate', effect_se: 'Standard error' };
const inputLabel = f => fieldById(f)?.label || INPUT_LABELS[splitField(f).base] || sentenceLabel(splitField(f).base);
// The studies a Run pools: included, complete and valid (the same list Run
// uses, so a moderator offered here is one Run accepts). Every record with a
// value, excluded ones too, was offered before, and a moderator valid only
// on that wider set was silently dropped at Run.
function readyPapers(s) {
  if (outcomeById(s, outcomeOf()).derived) return [];
  const m = opt('measure'), units = pooledInputs(s, '', m, slotOf(s)).units;
  return [...new Set(zeroEvents(m, units.map(u => u.values)).used.map(i => units[i].paper))];
}

// Model settings for a pooled effect: set in the inspector, read by Run. They
// start from the last result, so what is shown is what produced it.
// Kept per outcome. The measure is the outcome's own, so extraction shows its inputs.
const optsBy = {};
const opts = () => (optsBy[outcomeOf()] ||= { measure: null, method: null, moderator: null, test: null, pi: null });
// The settings a saved result used are read from what it recorded (a.settings), else from its own fields;
// a result saved before settings were recorded shows the defaults below only where it recorded nothing.
const savedOpt = (a, k) => (k === 'pi' ? a?.settings?.pi : k === 'test' ? (a?.settings?.ci ?? a?.test) : a?.[k]);
const rawOpt = k => opts()[k] ?? (k === 'measure' ? outcomeById(get(), outcomeOf()).measure : null)
  ?? savedOpt(analysisOf(get(), slotOf()), k) ?? { measure: 'RR', method: 'REML', moderator: '', test: 'z', pi: 'follow' }[k];
// a rare-event model only with a measure it takes; with Mantel–Haenszel or Peto a moderator is a grouping (each subgroup pooled the same way, the
// test for subgroup differences across their estimates), with the GLMM a grouping or a regression
const opt = k => k === 'method' ? methodFor(rawOpt('measure'), rawOpt('method')) : rawOpt(k);

// One line per analysis under a Run and a Not run head (Component review 2026-10-21, item 7, after Plane's grouped list): the name, a
// quiet trailing word when nothing in the paper reads it, and the estimate at the end. The counts behind it (arms, studies complete)
// are the detail page's. Two analyses of one name are told apart by what they count, so no two rows read the same.
const ROW_LINE = 40;
const short = (a, pct) => (pct ? `${(Number(a.estimate) * 100).toFixed(1)}%` : `${a.measure} ${Number(a.estimate).toFixed(2)}`);
/** A repeated name gets what its outcome counts ("Two-stage vs single-stage: ASD, PJK"), else its place in the list. */
function distinctNames(rows) {
  const seen = new Map();
  for (const r of rows) seen.set(r.title, (seen.get(r.title) || 0) + 1);
  const used = new Map();
  return rows.map(r => {
    if (seen.get(r.title) < 2) return r;
    const items = r.counts || [];
    const what = items.length ? `${items.slice(0, 2).join(', ')}${items.length > 2 ? `, ${items.length - 2} more` : ''}` : 'no events chosen';
    let title = `${r.title}: ${what}`;
    const n = (used.get(title) || 0) + 1; used.set(title, n);
    if (n > 1) title = `${title} (${n})`;
    return { ...r, title };
  });
}
export const list = {
  title: 'Analyses',
  rowHeight: ROW_LINE,
  acts: refresh => [{ id: 'plist-add-outcome', label: 'Add outcome', icon: 'plus', iconOnly: true, role: 'quiet', plain: true, attrs: { 'aria-haspopup': 'menu' },
    run: btn => addOutcomeAsk({ rerender: refresh }, { currentTarget: menuAnchor(btn) }) }],
  get empty() { return 'No analyses'; },
  get hideEmpty() { return lone(get()); },
  // the analyses themselves: group heads, Calculators and Saved analyses are not counted
  count: rows => rows.filter(r => !r.group && r.id !== 'tools' && r.id !== 'advisor' && r.id !== 'saved' && r.id !== SWIM).length,
  items(s) {
    if (lone(s)) return [];
    const run = [], notRun = [], show = offered(s);
    if (show.includes('registered')) { const r = registeredAnalysis(s); run.push({ id: 'registered', title: 'Cited run', meta: plural(r.analyses || (r.sections || []).length, 'analysis', 'analyses'), mark: r.stale ? 'Data changed' : '' }); }
    const { rows } = survivalRows(); const sv = s.survival;
    // an event an outcome of its own counts is called by that outcome's name ("asd" is ASD); any other as written, capitalised
    const eventName = w => outcomes(s).find(x => x.derived?.items?.length === 1 && x.derived.items[0] === w)?.name || String(w || '').replace(/^./, c => c.toUpperCase());
    if (show.includes('survival')) (sv?.km ? run : notRun).push({ id: 'survival', title: 'Time to event',
      meta: !sv?.km ? '' : arr(sv.km.groups).length > 1 ? `p ${pval(Number(sv.km.logrankP))}` : plural(sv.events, 'event') });
    const n = caseRows().length;
    if (show.includes('describe')) (n ? run : notRun).push({ id: 'describe', title: 'Descriptives', meta: n ? plural(n, 'patient') : '' });
    if (show.includes('propensity')) ((s.propensityAnalyses || []).length ? run : notRun).push({ id: 'propensity', title: 'Propensity adjustment', meta: (s.propensityAnalyses || []).length ? plural(s.propensityAnalyses.length, 'run') : '' });
    const several = shownOutcomes(s).length > 1, pooled = [];
    for (const o of shownOutcomes(s)) {
      if (!show.includes(pairwiseId(o.id))) continue;
      const a = analysisOf(s, o.id), empty = !setUp(s, o);
      const base = { id: pairwiseId(o.id), title: several ? o.name : 'Pooled effect', counts: (o.derived?.items || []).map(eventName),
        // the detail line the row had, as its tooltip: the counts are one hover away, not a second line
        sub: '', meta: '', mark: a && notUsed(s, o.id) ? 'Not used' : '' };
      if (empty) { pooled.push([2, { ...base, meta: 'Not set up' }]); continue; }
      const pct = !!o.derived && !isContrast(o.derived);
      pooled.push([a ? 0 : 1, { ...base, meta: a ? short(a, pct) : '' }]);
    }
    // stable: outcomes keep their order within each group
    for (const [rank, item] of pooled) (rank === 0 ? run : notRun).push(item);
    const named = distinctNames([...run, ...notRun]);
    const runN = named.slice(0, run.length), notN = named.slice(run.length);
    const tools = [...(show.includes(SWIM) ? [extraItems(s).find(x => x.id === SWIM)] : []),
      ...(show.includes('advisor') ? [{ id: 'advisor', title: 'Advisor', meta: '', mark: '' }] : []),
      ...(show.includes('tools') ? [{ id: 'tools', title: 'Calculators', meta: '', mark: '' }] : []),
      ...(show.includes('saved') ? [{ id: 'saved', title: 'Saved analyses', meta: '', mark: '' }] : [])].filter(Boolean).map(x => ({ ...x, sub: '' }));
    return [...(runN.length ? [{ id: 'g:run', group: true, title: 'Run' }, ...runN] : []),
      ...(notN.length ? [{ id: 'g:not-run', group: true, title: 'Not run' }, ...notN] : []),
      ...(tools.length ? [{ id: 'g:tools', group: true, title: 'Tools' }, ...tools] : [])];
  },
};
/** Opens an analysis by its id; 'pooled' is the first pooled outcome (lib/help-topics.mjs routes). Returns whether the project offers it. */
export function select(id) { const o = offered(get()); if (id === 'pooled') id = o.find(k => k.startsWith('pairwise')); if (!o.includes(id)) return false; mode = id; return true; }
/** A help row's place on this page (lib/help-open.mjs): the analysis, its calculator, and the Advisor's question when it came from one. */
export function selectHelp(route, topicId = '') {
  if (!select(route.select)) return false;
  if (route.tool) openCalculator(route.tool);
  if (route.select === 'advisor' && topicId) openQuestion(topicId);
  return true;
}
/** What the help's routes can open here (lib/help-open.mjs): the Advisor, the Calculators, a pooled outcome's page. */
export function helpHas(s = get()) { const o = offered(s); return { advisor: o.includes('advisor'), tools: o.includes('tools'), pooled: o.some(k => k.startsWith('pairwise')) }; }
/** Opens on an outcome's pooled analysis: the Overview's Open changed. */
export const selectOutcome = id => select(pairwiseId(id));
export function selectSlot(slot) {
  const { outcomeId, tp } = parseSlot(slot);
  selectOutcome(outcomeId);
  tpBy[outcomeId] = tp;
}
export function selected() { return current(get()); }

/** The inspector's Details for the selected analysis. */
export function inspect(ctx) {
  current(get());
  if (mode === 'survival') {
    const { rows, excluded } = survivalRows(); const sv = get().survival;
    return [{ title: 'Data', html: `<dl class="props">
        <dt>Patients</dt><dd>${rows.length}</dd><dt>Events</dt><dd>${rows.filter(r => r.event).length}</dd>
        <dt>Excluded</dt><dd>${excluded.length}</dd>
        ${sv?.at ? `<dt>Run</dt><dd>${esc(day(sv.at))}</dd>` : ''}</dl>
        ${inspectorActions({ id: 'an-patient-acts', label: 'Data actions', actions: [{ id: 'an-go-patients', label: 'Patient data', icon: 'patients', attrs: { 'data-go-patients': '' } }] })}`,
      wire: el => el.querySelector('[data-go-patients]').onclick = () => ctx.go('patients') }];
  }
  if (mode === 'tools' || mode === 'advisor' || mode === 'propensity') return [];
  if (mode === 'saved') return savedInspect({ say: ctx?.say, open: h => { if (h.slot) selectSlot(h.slot); else select(h.select); ctx?.rerender?.(); } });
  if (mode === 'registered') return [];
  if (mode === SWIM) return swimInspect();
  if (mode === 'describe') {
    const rows = caseRows(), g = roleColumn('group');
    return [{ title: 'Data', html: `<dl class="props">
        <dt>Patients</dt><dd>${rows.length}</dd><dt>Variables</dt><dd>${ipdColumns().length}</dd>
        <dt>Group</dt><dd>${esc(g?.name || '—')}</dd></dl>
        ${inspectorActions({ id: 'an-patient-acts', label: 'Data actions', actions: [{ id: 'an-go-patients', label: 'Patient data', icon: 'patients', attrs: { 'data-go-patients': '' } }] })}`,
      wire: el => el.querySelector('[data-go-patients]').onclick = () => ctx.go('patients') }];
  }
  const s = get(), oid = outcomeOf(), slot = slotOf(s), a = analysisOf(s, slot), ready = readyPapers(s);
  const derived = outcomeById(s, oid).derived, o = outcomeById(s, oid);
  const f = (x, d = 2) => Number(x).toFixed(d);
  const vec = v => Array.isArray(v) ? v : Array.isArray(v?.values) ? v.values : v == null ? [] : [v];
  const cands = moderatorCandidates(s, ready, needed());
  const sel = (id, label, options, cur) => `<label class="field"><span>${label}</span><select data-opt="${id}" aria-label="${label}">
      ${options.map(([v, l]) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const fact = (k, label, list, cur) => `<label class="field"><span>${label}</span><select data-outcome-fact="${k}" aria-label="${label}">
      ${list.map(([v, l]) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const secs = [{ title: 'Outcome', html: `<div class="an-settings">
      <label class="field"><span>Name</span><input data-outcome-name value="${esc(o.name)}" maxlength="80"></label>
      <label class="field"><span>Definition</span><textarea data-outcome-definition rows="3" aria-label="Definition">${esc(o.definition || '')}</textarea></label>
      ${fact('priority', 'Priority', PRIORITIES, priorityOf(s, oid))}
      ${fact('benefit', 'Direction of benefit', BENEFIT, benefitOf(s, oid))}
      ${oid !== PRIMARY && (s.templates || []).length ? `<label class="field"><span>Inputs</span><select data-outcome-source aria-label="Inputs">
        <option value="fields"${derived ? '' : ' selected'}>Extraction fields</option><option value="text"${derived && !isContrast(derived) ? ' selected' : ''}>Counts in a table's text</option><option value="contrast"${isContrast(derived) ? ' selected' : ''}>Two arms in a table's text</option></select></label>` : ''}</div>
      ${usedInHtml(s, oid)}
      ${inspectorActions({ id: 'an-outcome-acts', label: 'Outcome actions', ...(oid === PRIMARY ? { actions: [{ id: 'an-outcome-hide', label: 'Hide outcome', icon: 'close' }] } : { overflow: [{ id: 'an-outcome-remove', label: 'Remove outcome', danger: true }] }) })}
      ${derived ? '' : timepointsHtml(s, oid)}`,
    wire: el => {
      el.querySelectorAll('[data-outcome-fact]').forEach(x => x.onchange = () => { update(st => setOutcomeFacts(st, oid, { [x.dataset.outcomeFact]: x.value })); ctx?.rerender(); });
      const src = el.querySelector('[data-outcome-source]');
      if (src) src.onchange = e => { update(st => (e.target.value === 'text' ? proportions.startDerived(st, oid) : e.target.value === 'contrast' ? comparative.startComparison(st, oid) : proportions.stopDerived(st, oid))); ctx?.rerender(); };
      // one outcome, one name: its GRADE row, SWiM domain and plan rows are renamed with it (lib/outcome-links.mjs)
      el.querySelector('[data-outcome-name]').onchange = e => { update(st => renameEverywhere(st, oid, e.target.value)); ctx?.rerender(); ctx?.refreshCounts?.(); };
      autoGrow(el.querySelector('[data-outcome-definition]'), { max: 200 });
      el.querySelector('[data-outcome-definition]').onchange = e => { update(st => setOutcomeDefinition(st, oid, e.target.value)); ctx?.rerender(); };
      const hide = el.querySelector('#an-outcome-hide');
      if (hide) hide.onclick = () => hideOutcome(ctx, oid);
      const rm = el.querySelector('#an-outcome-remove');
      if (rm) rm.onclick = async () => {
        const point = undoPoint(), name = outcomeById(get(), oid).name;
        update(st => removeEverywhere(st, oid)); mode = 'pairwise'; ctx?.rerender();
        offerUndo(point, `Removed ${name}`, () => ctx?.rerender());
      };
      if (!derived) wireTimepoints(el, ctx, oid);
    } }];
  // counts read from a table's text: a proportion per arm, with its own model and inputs
  // a comparison set up from a figure's caption and not run yet opens on what was filled in and what is left (views/analysis-comparative.mjs)
  if (isContrast(derived)) { const c = comparative.inspect(ctx, oid); return [...c.filter(x => x.setup), ...secs, ...c.filter(x => !x.setup)]; }
  if (derived) return [...secs, ...proportions.inspect(ctx, oid)];
  secs.push({ title: 'Model', html: `<div class="an-settings">
      ${sel('measure', 'Effect measure', MEASURES.map(m => [m.id, m.label]), opt('measure'))}
      ${sel('method', 'Model', estimatorsFor(opt('measure')), opt('method'))}
      ${opt('method') === 'EE' || isRare(opt('method')) || isGlmm(opt('method')) ? '' : sel('test', 'Confidence interval', INFERENCE, opt('test'))}
      ${opt('method') === 'EE' || isRare(opt('method')) || isGlmm(opt('method')) ? '' : sel('pi', 'Prediction interval', PREDICTION, opt('pi'))}
      ${sel('moderator', 'Moderator', [['', 'No moderator'], ...cands.filter(m => !isRare(opt('method')) || m.kind === 'group').map(m => [m.field.id,
        `${m.field.label}${m.kind === 'group' ? ` (${m.levels.length} groups)` : ' (regression)'}`])], opt('moderator'))}</div>
      ${measureOf(opt('measure')).warning === 'freeman-tukey' ? `<div class="note spaced" data-ui-help>${FT_WARNING}</div>` : ''}`,
    wire: el => ['measure', 'method', 'moderator', 'test', 'pi'].forEach(k => {
      const x = el.querySelector(`[data-opt="${k}"]`); if (!x) return;
      x.onchange = e => {
        opts()[k] = e.target.value;
        // the interval choice exists only for a random-effects model, the moderator not for a rare-event model
        if (k === 'method') ctx?.rerender();
        // A new measure needs other inputs: extraction and this view follow it.
        if (k === 'measure') { update(st => setOutcomeMeasure(st, oid, e.target.value)); ctx?.rerender(); }
      }; }) });
  // studies with several treated arms: the comparison or a split control, per study (lib/multi-arm.mjs)
  if (armsApply(opt('measure'))) secs.push(multiArmSection(s, ctx));
  if (!a) return secs;
  secs.push({ title: 'Heterogeneity', meta: `k = ${a.k}`, html: `<dl class="props">
      ${heterogeneityRows(a).map(([l, t]) => `<dt>${l}</dt><dd>${esc(t)}</dd>`).join('')}
      <dt>Q</dt><dd>${f(a.q)} (p = ${f(a.qp, 3)})</dd>
      ${a.cmh != null ? `<dt>Cochran–Mantel–Haenszel</dt><dd>${f(a.cmh)} (p = ${f(a.cmhp, 3)})</dd>` : ''}
      ${a.tarone != null ? `<dt>Tarone's test</dt><dd>${f(a.tarone)} (p = ${f(a.taronep, 3)})</dd>` : ''}
      ${a.egger_z != null ? `<dt>Egger's test</dt><dd>z = ${f(a.egger_z)}, p = ${f(a.egger_p, 3)}${a.k < 10 ? '; k < 10' : ''}</dd>` : ''}</dl>` });
  const est = vec(a.loo_est), lo = vec(a.loo_lo), hi = vec(a.loo_hi), i2 = vec(a.loo_i2), labels = a.labels || [];
  if (est.length) secs.push({ title: 'Leave one out', meta: String(est.length), html: `<dl class="props">${est.map((e, i) =>
      `<dt>${esc(labels[i] || `Study ${i + 1}`)}</dt><dd>${f(e)} [${f(lo[i])}, ${f(hi[i])}], I² ${f(i2[i], 1)}%</dd>`).join('')}</dl>` });
  return secs;
}

/**
 * The title bar is the page's head (lib/topbar.mjs): the open analysis is its title, what it counts or waits for is beside it, and Run
 * is its primary; the analyses themselves are the list pane's. Each kind of analysis declares its own part.
 */
export function page(rerender) {
  const s = get(); current(s);
  const title = modeTitle();
  if (mode === 'survival') return survivalPage(title, rerender);
  if (mode === 'describe') return describePage(title);
  if (mode === 'tools') { const spec = toolsPage(rerender), other = lone(s) && offered(s).find(k => k !== 'tools' && k !== 'advisor');
    return other ? { ...spec, back: { label: `Back to ${other === 'registered' ? 'Cited run' : MODES.find(([id]) => id === other.split(':')[0])?.[1] || 'Analysis'}`, run: () => { mode = other; rerender(); } } } : spec; }
  if (mode === 'advisor') { const spec = advisorPage(), other = lone(s) && offered(s).find(k => k !== 'tools' && k !== 'advisor');
    return other ? { ...spec, back: { label: `Back to ${other === 'registered' ? 'Cited run' : MODES.find(([id]) => id === other.split(':')[0])?.[1] || 'Analysis'}`, run: () => { mode = other; rerender(); } } } : spec; }
  if (mode === 'propensity') return propensityPage();
  if (mode === 'saved') return savedPage(offered(s).includes('tools') ? () => { mode = 'tools'; rerender(); } : null);
  if (mode === 'registered') { const r = registeredAnalysis(s); // the Advisor is in the bar, not under More: the run's page has no list beside it to reach the Advisor from (28 Nov 2026)
    const toAdvisor = lone(s) && offered(s).includes('advisor') ? [{ id: 'an-open-advisor', label: 'Advisor', icon: 'scale', run: () => { mode = 'advisor'; rerender(); } }] : [];
    // the results file as written, a press away (the owner, 30 Nov 2026: the page is the app's results hub; the report stays one button off)
    const toFile = r?.file ? [{ id: 'an-open-results', label: 'Results file', icon: 'file', run: () => openRunResults(get()) }] : [];
    return { title: 'Cited run', status: { text: r?.stale ? 'Data changed' : '', ch: 12 }, actions: [...toFile, ...toAdvisor],
    ...(lone(s) ? { overflow: [
      ...(offered(s).includes('tools') ? [{ id: 'an-open-tools', label: 'Calculators', run: () => { mode = 'tools'; rerender(); } }] : [])] } : {}) }; }
  if (mode === SWIM) return swimPageSpec();
  const o = outcomeById(s, outcomeOf());
  if (!setUp(s, o) && !enterable(s, o)) return { title, status: { text: 'Not set up', ch: 12 }, actions: [] };
  if (isContrast(o.derived)) return comparative.contrastPage(outcomeOf(), title);
  if (o.derived) return proportions.proportionPage(outcomeOf(), title);
  return pairwisePage(s, title, slotOf(s));
}

// Exact copies of an analysis that hold nothing (a repeated Apply made seven "Two-stage vs single-stage", 2026-10-22): one notice over the page
// names them and removes them in one press; the first of each set, and anything with a result or a value, stays.
export function render(el, ctx) {
  const out = renderPage(el, ctx), dups = duplicateOutcomes(get());
  if (dups.length && el.isConnected !== false) {
    const names = [...new Set(dups.map(id => outcomeById(get(), id)?.name).filter(Boolean))];
    el.insertAdjacentHTML('afterbegin', uiNotice({ id: 'an-dups', label: 'Repeated analyses', text: `${dups.length} ${dups.length === 1 ? 'analysis repeats' : 'analyses repeat'} ${names.map(n => `"${n}"`).join(', ')} exactly and hold no result`,
      actions: [{ id: 'an-dups-remove', label: 'Remove copies', icon: 'trash' }] }));
    el.querySelector('#an-dups-remove')?.addEventListener('click', () => { update(st => { for (const id of duplicateOutcomes(st)) removeOutcome(st, id); return st; }); ctx.refreshCounts?.(); ctx.rerender(); });
  }
  return out;
}
function renderPage(el, ctx) {
  ensureLinked(get, update);   // GRADE rows, SWiM domains and plan rows named before outcomes had one id take its id
  current(get());
  if (mode === 'survival') return renderSurvival(el, ctx);
  if (mode === 'describe') return renderDescriptives(el, ctx);
  if (mode === 'tools') return renderTools(el, ctx);
  if (mode === 'advisor') return renderAdvisor(el, ctx, { has: { ...helpHas(), change: !!get().synthesis?.change },
    // a question's row goes to where it is done (lib/help-open.mjs): another analysis is this page redrawn
    follow: async route => (await import('../lib/help-open.mjs')).followHelp(route, null, {
      viewOf: k => (k === 'syntheses' ? import('./syntheses.mjs') : import('./analysis.mjs')), go: k => (k === 'analysis' ? ctx.rerender() : ctx.go(k)) }) });
  if (mode === 'propensity') return renderPropensity(el,ctx);
  if (mode === 'saved') return renderSaved(el, ctx);
  if (mode === 'registered') { mountRegisteredAnalysis(el, ctx, get()); return; }
  if (mode === SWIM) return renderSwim(el, ctx);
  const o = outcomeById(get(), outcomeOf());
  if (!setUp(get(), o) && !enterable(get(), o)) return renderNotSetUp(el, ctx, o);
  if (isContrast(o.derived)) return comparative.render(el, ctx, outcomeOf());
  if (o.derived) return proportions.render(el, ctx, outcomeOf());
  return renderPairwise(el, ctx, slotOf());
}

/**
 * Whether an outcome has anything to pool: a saved result, or a value for one
 * of its inputs in any study, or (read from a table's text) a count in any
 * arm. The primary outcome exists in every review; one nobody set up says so
 * rather than listing every study as incomplete.
 */
function setUp(s, o) {
  // Reported models can be entered here through the same accepted extraction cells.
  if (measureOf(o.measure).family === 'reported') return true;
  if (analysisOf(s, o.id)) return true;
  if (isContrast(o.derived)) return comparative.setUpContrast(s, o);
  if (o.derived) return ((o.derived.column || o.derived.kind === 'composite') && pooledInputs(s, '', 'PR', o.id).units?.some(u => u.status !== 'missing')) || false;
  const ids = new Set(timepointsOf(s, o.id).flatMap(t => inputFields(o.measure).map(f => fieldFor(f, slotId(o.id, t.id)))));
  return cellsOf(s).some(r => ids.has(addressOf(r).slice(String(r.study).length + 1)));
}

/** An outcome whose inputs can be typed here: one pooled from extraction fields, with studies to type them for (the grid opens empty). */
const enterable = (s, o) => !o.derived && gridApplies(o.measure) && poolEligible(s).length > 0;

function hideOutcome(ctx, oid) {
  update(st => setOutcomeHidden(st, oid, true));
  mode = offered(get())[0] || 'pairwise'; ctx.rerender(); ctx.refreshCounts?.();
}

// What each kind of measure is pooled from, as the empty state says it.
const NEEDS = { binary: 'events and totals in both arms', continuous: 'means, SDs and totals in both arms', generic: 'a hazard ratio with its 95% CI',
  rate: 'events and person-time in both arms', proportion: 'events and a total', 'single-mean': 'a mean, SD and total', correlation: 'a correlation and its sample size' };

/** An outcome with no inputs: what it needs, and the ways on. */
function renderNotSetUp(el, ctx, o) {
  const s = get();
  const text = isContrast(o.derived) ? 'Choose the arm column, the two sides and the items its counts are read from.' : o.derived ? 'Choose the table, column and item its counts are read from.' : `Needs ${NEEDS[measureOf(o.measure).family] || 'its inputs'} for each study, entered in Extraction.`;
  el.innerHTML = `<div class="panel">
    <div class="panel-body">${emptyState({ icon: 'analysis', title: `No inputs for ${o.name}`,
      actions: [
        ...(o.derived ? [] : [{ id: 'an-extract', label: 'Extraction', icon: 'extraction', primary: true }]),
        ...(o.id !== PRIMARY && !o.derived && (s.templates || []).length ? [{ id: 'an-text', label: 'Counts in a table', icon: 'table' }] : []),
        o.id === PRIMARY ? { id: 'an-hide', label: 'Hide outcome', icon: 'close' } : { id: 'an-remove', label: 'Remove outcome', icon: 'trash' }] })}</div></div>`;
  // the guidance names the inputs; it is a design choice, marked and short
  const detail = document.createElement('div');
  detail.className = 'empty-detail'; detail.dataset.uiHelp = ''; detail.textContent = text;
  el.querySelector('.empty-title')?.after(detail);
  el.querySelector('#an-extract')?.addEventListener('click', () => ctx.go('extraction'));
  el.querySelector('#an-text')?.addEventListener('click', () => { update(st => proportions.startDerived(st, o.id)); ctx.rerender(); });
  el.querySelector('#an-hide')?.addEventListener('click', () => hideOutcome(ctx, o.id));
  el.querySelector('#an-remove')?.addEventListener('click', async () => {
    const point = undoPoint();
    update(st => removeEverywhere(st, o.id)); mode = offered(get())[0] || 'pairwise'; ctx.rerender();
    offerUndo(point, `Removed ${o.name}`, () => ctx.rerender());
  });
}

/** Add outcome: a new one, or, from a menu, an outcome that was hidden. */
async function addOutcomeAsk(ctx, e) {
  const hidden = outcomes(get()).filter(o => o.hidden);
  if (hidden.length && e?.currentTarget) {
    const at = e.currentTarget;
    return showMenu(at, [{ label: 'New outcome', icon: 'plus', run: () => newOutcome(ctx) }, '-',
      ...hidden.map(o => ({ label: `Show ${o.name}`, run: () => { update(st => setOutcomeHidden(st, o.id, false)); mode = pairwiseId(o.id); ctx.rerender(); } }))]);
  }
  return newOutcome(ctx);
}

async function newOutcome(ctx) {
  const name = await ask('Add outcome', { placeholder: 'e.g. Overall survival', confirm: 'Add' });
  if (!name?.trim()) return;
  // the outcome of that name if the review has one (shown again if hidden), else a new one, set up in Certainty and SWiM too
  let id; update(st => { id = addOutcomeNamed(st, name, opt('measure')); return st; });
  mode = pairwiseId(id); ctx.rerender(); ctx.refreshCounts?.();
}

// The record pane owns analysis navigation; the document names only the open analysis.
function modeTitle() {
  if (isPairwise() && shownOutcomes(get()).length > 1) return outcomeById(get(), outcomeOf()).name || 'Pooled effect';
  return MODES.find(([id]) => id === mode.split(':')[0])?.[1] || 'Analysis';
}

const REMOVAL_NOTE = 'Its extracted inputs and pooled result are removed, with its GRADE row and SWiM domain if they are empty.';

// Where else the outcome is (lib/outcome-links.mjs): its GRADE row, its SWiM domain and the plan's method, as facts.
function usedInHtml(s, oid) {
  const u = usesOf(s, oid), cells = Object.values(s.swim?.cells || {});
  const rated = g => certainty(g).final;   // 'Not rated' until a person rates the row (lib/grade.mjs)
  const judged = u.swim.reduce((n, d) => n + cells.filter(r => r?.[d.id]).length, 0);
  const methods = u.sap.map(r => String(r.method || '').trim()).filter(Boolean);
  return `<dl class="props">
    <dt>Certainty</dt><dd>${u.grade.length ? esc(u.grade.map(rated).join(', ')) : 'No GRADE row'}</dd>
    <dt>SWiM</dt><dd>${u.swim.length ? esc(plural(judged, 'study', 'studies')) : 'No outcome domain'}</dd>
    <dt>Analysis plan</dt><dd>${u.sap.length ? esc(methods.join('; ') || 'No method stated') : 'Not planned'}</dd></dl>`;
}
const pval = v => (v == null || Number.isNaN(v) ? '—' : v < 0.001 ? '<0.001' : v.toFixed(3));
const arr = v => (Array.isArray(v) ? v : v == null ? [] : [v]);

// ---- timepoints (plan G3) ---------------------------------------------------------
// An outcome measured at several times: each timepoint has its own inputs in
// Extraction and its own result here; the head's selector chooses which.
function timepointsHtml(s, oid) {
  const list = timepointsOf(s, oid), several = list.length > 1;
  const rows = list.map(t => uiRow({ main: { html: `<input data-tp-name="${esc(t.id)}" value="${esc(t.label || '')}" aria-label="Timepoint name" maxlength="40">` },
    end: uiRowEnd(t.id === FIRST_TP ? { reserve: true } : { more: { label: `More for ${t.label || 'timepoint'}`, attrs: { 'data-tp-more': t.id } } }) }));
  return `${several ? uiList({ id: 'an-tp-list', label: 'Timepoints', rows }) : ''}${inspectorActions({ id: 'an-tp-acts', label: 'Timepoint actions', actions: [{ id: 'an-tp-add', label: 'Add timepoint', icon: 'plus' }] })}`;
}
function wireTimepoints(el, ctx, oid) {
  el.querySelectorAll('[data-tp-name]').forEach(x => x.onchange = () => { update(st => renameTimepoint(st, oid, x.dataset.tpName, x.value)); ctx?.rerender(); });
  el.querySelectorAll('[data-tp-more]').forEach(b => b.onclick = () => showMenu(b, [{ label: 'Remove timepoint', icon: 'trash', danger: true, run: async () => {
    const t = timepointsOf(get(), oid).find(x => x.id === b.dataset.tpMore);
    const point = undoPoint();
    update(st => removeTimepoint(st, oid, b.dataset.tpMore)); ctx?.rerender(); ctx?.refreshCounts?.();
    offerUndo(point, `Removed ${t?.label || 'the timepoint'}`, () => ctx?.rerender());
  } }], { align: 'end' }));
  el.querySelector('#an-tp-add').onclick = async () => {
    const several = timepointsOf(get(), oid).length > 1;
    const first = several ? '' : await ask('Name of the timepoint so far', { placeholder: 'e.g. 6 months', confirm: 'Next' });
    if (!several && first == null) return;
    const label = await ask('Add timepoint', { placeholder: 'e.g. 12 months', confirm: 'Add' });
    if (!label?.trim()) return;
    let id; update(st => { id = addTimepoint(st, oid, label, first); return st; });
    tpBy[oid] = id; ctx?.rerender(); ctx?.refreshCounts?.();
  };
}

// ---- studies with several treated arms (Cochrane Handbook 23.3.4) --------------------
function multiArmSection(s, ctx) {
  const measure = opt('measure'), list = includedStudies(s).filter(p => multiArmOf(s, p.id));
  const others = includedStudies(s).filter(p => !multiArmOf(s, p.id));
  const how = m => [...m.arms.map(a => [a.id, `${a.label || a.id} vs ${m.control || 'control'}`]), ...(canSplit(measure) ? [['split', 'Each arm, control split']] : [])];
  const row = (p, i) => { const m = multiArmOf(s, p.id), h = handlingOf(m, measure);
    return `<div class="an-arm" data-arm-study="${esc(p.id)}">${uiBar({ kind: 'head', label: p.label, id: `an-arm-head-${i}`, lead: { title: p.label, level: 'h3' }, overflow: [{ id: `an-arm-rm-${i}`, label: 'Two arms only', attrs: { 'data-arm-rm': true } }] })}
      <div class="an-settings">
        <label class="field"><span>Treated arms</span><input data-arm-labels value="${esc(m.arms.map(a => a.label).join('; '))}" aria-label="Treated arms"></label>
        <label class="field"><span>Control</span><input data-arm-control value="${esc(m.control || '')}" aria-label="Control"></label>
        <label class="field"><span>Comparison</span><select data-arm-how aria-label="Comparison">${how(m).map(([v, l]) => `<option value="${esc(v)}"${v === h ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="field"><span>Reason</span><input data-arm-reason value="${esc(m.reason || '')}" aria-label="Reason"></label></div></div>`; };
  return { title: 'Multi-arm studies', meta: list.length ? String(list.length) : '', html: `${list.map(row).join('')}
      ${others.length ? `<div class="an-settings"><label class="field"><span>Add a study</span><select data-arm-add aria-label="Add a study with several treated arms">
        <option value="">—</option>${others.map(p => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('')}</select></label></div>` : ''}`,
    wire: el => {
      const labels = v => v.split(/;|\n/).map(x => x.trim()).filter(Boolean);
      el.querySelectorAll('[data-arm-study]').forEach(node => {
        const id = node.dataset.armStudy, m = () => multiArmOf(get(), id);
        node.querySelector('[data-arm-labels]').onchange = e => { const l = labels(e.target.value); if (l.length < 2) { e.target.value = m().arms.map(a => a.label).join('; '); return; } update(st => setArms(st, id, l, m().control)); ctx?.rerender(); };
        node.querySelector('[data-arm-control]').onchange = e => { update(st => setArms(st, id, m().arms.map(a => a.label), e.target.value)); ctx?.rerender(); };
        node.querySelector('[data-arm-how]').onchange = e => { update(st => setHandling(st, id, e.target.value, null)); ctx?.rerender(); };
        node.querySelector('[data-arm-reason]').onchange = e => { update(st => setHandling(st, id, null, e.target.value)); };
        node.querySelector('[data-arm-rm]').onclick = async () => {
          if (!await confirmAsk(`${get().papers.find(p => p.id === id)?.label}: two arms only?`, { detail: 'The first treated arm keeps its values; the other arms’ inputs stay in Extraction but are not pooled.', confirm: 'Two arms only' })) return;
          update(st => setArms(st, id, [])); ctx?.rerender(); ctx?.refreshCounts?.();
        };
      });
      el.querySelector('[data-arm-add]')?.addEventListener('change', async e => {
        const id = e.target.value; if (!id) return;
        const names = await ask('Treated arms', { placeholder: 'e.g. Low dose; High dose', confirm: 'Next' });
        if (!names || labels(names).length < 2) { e.target.value = ''; return; }
        const control = await ask('Control arm', { placeholder: 'e.g. Placebo', confirm: 'Add' });
        if (control == null) { e.target.value = ''; return; }
        update(st => setArms(st, id, labels(names), control)); ctx?.rerender(); ctx?.refreshCounts?.();
      });
    } };
}

// A row's inputs as the table shows them: a split control's share to two decimals.
const cellNum = v => (Number.isInteger(v) ? String(v) : Number.isFinite(v) ? String(Number(v.toFixed(2))) : String(v));
// The model's name where a result is shown.
const methodLabel = m => ({ MH: 'Mantel–Haenszel', PETO: 'Peto', GLMM: 'GLMM' })[m] || m;
// Arm sizes among a measure's inputs, for the participants a result covers.

function reportedPanel(s, measure, slot) {
  if (measureOf(measure).family !== 'reported') return '';
  const numeric = [['effect_estimate', 'Estimate'], ['effect_se', isRatio(measure) ? 'SE of log estimate' : 'SE'],
    ['effect_lo', 'CI lower'], ['effect_hi', 'CI upper'], ['effect_confidence', 'CI level (%)'], ['effect_df', 'CI degrees of freedom (optional)']];
  const metadata = [['effect_population', 'Population'], ['effect_contrast', 'Contrast / coefficient unit'],
    ['effect_adjustment', 'Model / adjustment variables'], ['effect_source', 'Source / table / model']];
  const record = p => {
    const r = reportedEffect(s, p.id, measure, slot), raw = r.raw;
    const control = (base, label, options = null) => {
      const value = raw[base] ?? '', disabled = isLocked(s, `${p.id}:${fieldFor(base, slot)}`) ? ' disabled' : '';
      const attrs = `data-reported-paper="${esc(p.id)}" data-reported-field="${base}" data-form-key="${esc(`reported:${p.id}:${fieldFor(base, slot)}`)}" aria-label="${esc(`${p.label || p.id}: ${label}`)}"${disabled}${disabled ? ' title="Locked accepted value"' : ''}`;
      return `<label class="field"><span>${esc(label)}</span>${options
        ? `<select ${attrs}>${options.map(([v, l]) => `<option value="${esc(v)}"${String(value || (base === 'effect_uncertainty' ? r.uncertainty : '')).toLowerCase() === v.toLowerCase() ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
        : `<input ${attrs} type="${numeric.some(([f]) => f === base) ? 'number' : 'text'}"${numeric.some(([f]) => f === base) ? ' step="any"' : ''} value="${esc(value)}"${base === 'effect_confidence' ? ' placeholder="95" min="0" max="100"' : base === 'effect_se' || base === 'effect_df' ? ' min="0"' : ''}>`}</label>`;
    };
    return `<details class="phase spaced" data-edit-record="${esc(`reported:${p.id}:${slot}`)}"${r.incomplete || r.invalid ? ' open' : ''}><summary>${esc(p.label || p.id)}, ${r.invalid ? 'invalid' : r.incomplete ? 'incomplete' : 'complete'}</summary>
      <div class="an-settings spaced">${control('effect_uncertainty', 'Uncertainty', [['SE', 'Reported SE'], ['CI', 'Symmetric Wald / t CI']])}
        ${numeric.filter(([f]) => f === 'effect_estimate' || (r.uncertainty === 'SE' ? f === 'effect_se' : f !== 'effect_se')).map(([f,l]) => control(f,l)).join('')}</div>
      <div class="an-settings">${control('effect_adjustment_type', 'Estimate type', [['', 'Choose'], ['adjusted', 'Adjusted'], ['unadjusted', 'Unadjusted']])}
        ${metadata.map(([f,l]) => control(f,l)).join('')}</div>
      ${r.errors.length ? `<div class="note">${esc(r.errors.join('; '))}</div>` : ''}</details>`;
  };
  return `<div class="panel"><div class="panel-head"><h2>Reported models</h2></div><div class="panel-body">
    <p data-ui-help>One model per study. Ratios require log-scale SEs.</p>
    ${includedStudies(s).map(record).join('')}
    <div class="an-settings spaced"><label class="field"><span>Plan for mixing adjustment types</span>
      <input id="reported-mix-reason" value="${esc(s.reportedEffectMix?.[slot] || '')}"></label></div>
    </div></div>`;
}

function wireReported(el, ctx, slot) {
  el.querySelectorAll('[data-reported-field]').forEach(x => x.onchange = () => {
    setManualValue(x.dataset.reportedPaper, fieldFor(x.dataset.reportedField, slot), x.value); rerenderForm(el, ctx); ctx.refreshCounts?.();
  });
  el.querySelector('#reported-mix-reason')?.addEventListener('change', e => {
    update(s => { s.reportedEffectMix ||= {}; s.reportedEffectMix[slot] = e.target.value.trim(); return s; }); rerenderForm(el, ctx);
  });
}

/** The result's one-line description: measure, model, interval, studies, timepoint. */
const resultMeta = a => `${effectName(a.measure)}, ${methodLabel(a.method)}${isHK(a.settings?.ci ?? a.test) ? `, Hartung–Knapp${(a.settings?.ci ?? a.test) === 'adhoc' ? ' (guarded)' : ''}` : ''}, k = ${a.k}${a.timepoint ? `, ${a.timepoint}` : ''}`;

/** What a pooled effect's Run would pool: the studies ready, whether Run must wait, and the count the title bar shows beside the title. */
function pairwiseState(s, slot) {
  const inputs = pooledInputs(s, '', opt('measure'), slot), { ready, incomplete, invalid, units } = inputs;
  const blocked = units.length < 2, mixBlocked = !!inputs.mix?.blocked;
  const count = `${ready.length} of ${ready.length + incomplete.length + invalid.length} complete`;
  const withRows = units.length > ready.length && `${count}, ${units.length} comparisons`.length <= 24 ? `${count}, ${units.length} comparisons` : count;
  return { inputs, blocked, mixBlocked, status: blocked || mixBlocked ? count : withRows };
}
/** A pooled effect's part of the title bar: how many studies are complete, Run, and the input download in More. */
function pairwisePage(s, title, slot) {
  const st = pairwiseState(s, slot);
  return { title,
    actions: [{ id: 'run', label: 'Run', icon: 'run', role: 'primary', disabled: st.blocked || st.mixBlocked, run: btn => acts.run?.(btn) }],
    overflow: [{ id: 'csv', label: 'Download inputs', run: () => acts.csv?.() }] };
}
// Run and the input download are the title bar's: the page drawn last binds what they act on.
const acts = {};

function renderPairwise(el, ctx, slot = PRIMARY) {
  const oid = outcomeById(get(), slot).id, analysis = analysisOf(get(), slot);
  const { inputs, blocked, mixBlocked } = pairwiseState(get(), slot);
  const { ready, incomplete, invalid, units } = inputs;
  const missing = incomplete.length;
  const inputStatus = pooledInputStatus(get(), analysis, slot);
  const notEstimable = zeroEvents(opt('measure'), units.map(u => u.values)).excluded;
  const tps = timepointsOf(get(), oid), tp = tpOf();
  // what Run waits for, with the labels joined by " · " (they carry commas of their own)
  const need = needed().map(inputLabel);

  // the inputs are a grid typed in place (./analysis-grid.mjs); a reported model keeps its per-study forms above and the table below
  const grid = gridApplies(opt('measure'));
  const sheet = grid ? inputSheet(opt('measure'), slot, `Inputs: ${outcomeById(get(), slot).name}${timepointLabel(get(), slot) ? `, ${timepointLabel(get(), slot)}` : ''}`, !!analysis) : null;
  el.innerHTML = `${reportedPanel(get(), opt('measure'), slot)}<div class="panel">
    ${grid ? uiBar({ kind: 'head', label: 'Inputs', id: 'an-inputs-head', lead: { title: 'Inputs' }, message: { id: 'an-inputs-msg', text: gridMessage() }, actions: sheet.actions }) : ''}
    ${tps.length > 1 ? uiBar({ kind: 'tools', label: 'Timepoint', id: 'an-tp-tools', filters: [{ type: 'select', id: 'an-tp', label: 'Timepoint', value: tp, options: tps.map(t => [t.id, t.label || t.id]) }] }) : ''}
    <div class="panel-body">
      ${blocked ? uiNotice({ id: 'an-blocked', label: 'Study inputs', text: `Needs ${need.join('; ')} in at least two studies.`, actions: [{ id: 'an-fix-inputs', label: 'Review extraction', icon: 'extraction' }] }) : ''}
      ${grid ? sheet.html
        : blocked ? '' : `<table><thead><tr><th class="grow">Study</th>${needed().map(f => `<th>${esc(inputLabel(f))}</th>`).join('')}</tr></thead>
           <tbody>${units.map(u => `<tr><td class="grow">${u.contrast ? `<span class="an-contrast">${esc(u.label)}</span>` : studyCell(u.paper, { open: true, titleLine: false })}</td>${u.values.map(v =>
             `<td>${esc(cellNum(v))}</td>`).join('')}</tr>`).join('')}</tbody></table>`}
      ${missing ? `<div class="note spaced">${missing} incomplete</div>` : ''}
      ${invalid.length ? `<div class="note spaced">${invalid.length} invalid ${invalid.length === 1 ? 'row' : 'rows'}</div>` : ''}
      ${mixBlocked ? '<div class="note spaced">Combining adjusted and unadjusted estimates requires a recorded plan.</div>' : ''}
      ${notEstimable.length ? `<div class="note spaced">${notEstimable.length} not estimable; zero events, both arms</div>` : ''}
    </div></div>
    <div class="panel" id="out" ${analysis ? '' : 'hidden'}>
      ${uiBar({ kind: 'head', label: 'Result', id: 'an-result-head', lead: { title: 'Result' }, message: analysis ? { id: 'rmeta', text: resultMeta(analysis) } : { id: 'rmeta', text: '' },
        actions: [{ id: 'interpret', label: 'Results text', icon: 'sparkle', disabled: inputStatus !== 'current' }] })}
      <div class="panel-body">${inputStatus === 'stale' ? '<div class="note">Inputs changed, run again</div>' : inputStatus === 'untracked' ? '<div class="note">Input record unavailable, run again</div>' : ''}<div id="summary"></div><div data-analysis-power></div><div id="interp"></div><div id="methodsHost"></div></div>
    </div>
    <div id="forestHost" ${analysis ? '' : 'hidden'}>${figurePanel({ title: 'Forest plot', id: 'forest', zoom: !(analysis && forestData(analysis)) })}</div>
    <div class="panel" id="modHost" hidden>
      <div class="panel-head"><h2>Subgroups</h2><span class="meta"></span></div>
      <div class="panel-body tight"></div>
    </div>
    <div id="sensHost"></div>
    <div id="funnelHost" hidden>${extraSection({ id: 'funnel', title: 'Funnel plot', body: figurePanel({ title: 'Funnel plot', id: 'funnel', zoom: !(analysis && funnelInputs(analysis)) }) })}</div>
    <div id="extrasHost">${analysis ? extrasHtml() : ''}</div>`;

  if (analysis) show(analysis);
  trackSections(el);

  wireStudies(el, ctx);
  if (grid) wireGrid(el, ctx, opt('measure'), slot);
  wireReported(el, ctx, slot);
  el.querySelector('#an-tp')?.addEventListener('change', e => { tpBy[oid] = e.target.value; ctx.rerender(); });
  el.querySelector('#interpret')?.addEventListener('click', async () => {
    const a = analysisOf(get(), slot); if (!a) return;
    if (pooledInputStatus(get(), a, slot) !== 'current') return;
    const b = el.querySelector('#interpret'), host = el.querySelector('#interp'); b.disabled = true;
    try {
      const linked = linkedResultParagraph(a, resultPrefix(slot));
      const byKey = new Map(allResults(get()).map(r => [r.key, r.text]));
      const text = linked.replace(/\{\{([A-Za-z0-9._:-]+)\}\}/g, (_, key) => byKey.get(key) ?? `{{${key}}}`);
      host.innerHTML = proposalBox({ id: 'interp-prop', title: 'Results paragraph', meta: 'calculated', accept: 'Insert into manuscript', body: esc(text) });
      host.querySelector('[data-discard]').onclick = () => { host.innerHTML = ''; };
      host.querySelector('[data-accept]').onclick = () => {
        if (pooledInputStatus(get(), a, slot) !== 'current') { host.textContent = 'Inputs changed, run again'; return; }
        update(st => {
          st.manuscript = st.manuscript || { blocks: [], snapshot: {} };
          st.manuscript.snapshot = st.manuscript.snapshot || {};
          const byKey = new Map(allResults(st).map(r => [r.key, r]));
          for (const token of resultTokens(linked)) st.manuscript.snapshot[token.key] = byKey.get(token.key)?.text;
          const blocks = st.manuscript.blocks;
          const at = blocks.findIndex(x => /^h/.test(x.type) && /results/i.test(x.text));
          let end = at < 0 ? blocks.length : at + 1;
          while (end < blocks.length && !/^h/.test(blocks[end].type)) end++;
          blocks.splice(end, 0, blankBlock('p', linked));
          return st;
        });
        host.innerHTML = ''; ctx.refreshCounts();
      };
    } catch (err) { host.textContent = err.message.slice(0, 120); }
    b.disabled = false;
  });
  acts.csv = () => {
    const cols = needed();
    const reported = measureOf(opt('measure')).family === 'reported';
    const out = [['Study', 'Comparison', ...cols.map(inputLabel), ...(reported ? ['Population', 'Estimate type', 'Adjustment variables', 'Source', 'Uncertainty input', 'Reported CI lower', 'Reported CI upper', 'Reported CI level (%)', 'Reported CI df'] : [])]];
    for (const u of units) out.push([u.paper.label, u.contrast ? u.label : '', ...u.values,
      ...(reported ? [u.identity.population, u.identity.adjustmentType, u.identity.adjustment, u.identity.source, u.uncertainty, u.raw.effect_lo, u.raw.effect_hi, u.raw.effect_confidence ?? 95, u.raw.effect_df] : [])]);
    downloadCsv(out, 'analysis-input.csv');
  };
  el.querySelector('#an-fix-inputs')?.addEventListener('click', () => ctx.go('extraction'));
  acts.run = async btn => {
    if (pooledInputs(get(), '', opt('measure'), slot).snapshot !== inputs.snapshot) { ctx.rerender(); return; }
    const measure = opt('measure'), method = opt('method');
    if (inputs.mix?.blocked) { ctx.rerender(); return; }
    const resultHost = el.querySelector('#out'), summaryHost = el.querySelector('#summary');
    const say = t => { if (summaryHost) summaryHost.textContent = t; if (resultHost) resultHost.hidden = false; };
    // the rows pooled, the zero-event handling (plan I4), the moderator, the result as kept and the JavaScript pool: lib/pooled-plan.mjs
    // pairwisePlan's, which an automatic re-run reads too (lib/auto-rerun.mjs)
    const plan = pairwisePlan(get(), slot, { measure, method, test: opt('test'), pi: opt('pi'), moderator: opt('moderator') || '' });
    if (!plan.ok) { say(plan.reason); return; }
    const { modId, js, build: buildA } = plan;
    const guard = analysisRunGuard(get, s => pooledInputs(s, modId, measure, slot).snapshot, projectGeneration);
    if (js) {
      update(s => saveAnalysis(s, slot, { ...buildA(js), engine: 'js', checking: true }));
      ctx.rerender();
    }
    btn.disabled = true;
    let res;
    try {
      const { packages, code } = pairwiseR(plan);
      res = await runR(packages, code, js ? () => {} : say);
    } catch (err) {
      // An R error (a model that does not converge, a package that fails to
      // load) is shown where the result would be, and Run stays usable.
      if (js) { update(s => { const was = analysisOf(s, slot); if (was?.checking) saveAnalysis(s, slot, { ...was, checking: false }); return s; }); return; }
      say(String(err?.message || err).slice(0, 160));
      btn.disabled = false;
      return;
    }
    btn.disabled = false;
    const discarded = guard.reason();
    if (discarded) { if (guard.belongs()) { say(discarded); ctx.refreshCounts?.(); } return; }
    const a = pairwiseFromR(plan, res);   // lib/pooled-plan.mjs: one funnel, the figures compacted, jsCheck
    update(s => saveAnalysis(s, slot, a));
    if (btn.isConnected !== false || (js && el.isConnected)) ctx.rerender(); else ctx.refreshCounts?.();
  };

  function show(a) {
    const f = (x, d = 2) => Number(x).toFixed(d);
    el.querySelector('#out').hidden = false;
    el.querySelector('#rmeta').textContent = resultMeta(a);
    el.querySelector('#summary').innerHTML =
      `<table><tbody>
        <tr><th>Pooled ${esc(effectName(a.measure))}</th><td>${f(a.estimate)} [${f(a.lo)}, ${f(a.hi)}]</td></tr>
        ${a.pi_lo != null ? `<tr><th>95% prediction interval</th><td>${f(a.pi_lo)} to ${f(a.pi_hi)}</td></tr>` : ''}
        ${isRare(a.method) ? `<tr><th>Model</th><td>${a.method === 'MH' ? 'Mantel–Haenszel, common effect' : "Peto's one-step odds ratio, common effect"}</td></tr>` : ''}
        ${heterogeneityRows(a).map(([l, t]) => `<tr><th>${l}</th><td>${esc(t)}</td></tr>`).join('')}
        ${a.zeroEvents ? `<tr><th>Zero events</th><td>${esc(a.zeroEvents)}</td></tr>` : ''}
        ${a.multiArm ? `<tr><th>Multi-arm studies</th><td>${esc(a.multiArm)}</td></tr>` : ''}
      </tbody></table>`;
    // the methods are part of the result: one panel, the methods under the numbers
    const diffs = revmanDifferences(a);
    tablesFor(slot);   // the sections' tables keep their order by this outcome and timepoint
    el.querySelector('#methodsHost').innerHTML = extraSection({ id: 'methods', title: 'Methods used', meta: a.settings ? 'Recorded with the result' : 'Run before settings were recorded', open: true,
      body: `<table><tbody>${[...methodsUsed(a), ...extrasMethods(a)].map(([l, t]) => `<tr><th>${esc(l)}</th><td>${esc(t)}</td></tr>`).join('')}</tbody></table>
      ${diffs.length ? `<table data-static><thead><tr><th class="grow">Differs from RevMan 2025</th><th>RevMan</th><th>This result</th></tr></thead>
        <tbody>${diffs.map(([l, r, t]) => `<tr><td class="grow">${esc(l)}</td><td>${esc(r)}</td><td>${esc(t)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${a.reportedIdentities?.length ? `<table data-static><thead><tr><th>Study</th><th>Population</th><th>Contrast</th><th>Adjustment</th><th>Source</th></tr></thead><tbody>
        ${a.reportedIdentities.map((r,i) => `<tr><td>${esc(a.labels?.[i] || r.paperId)}</td><td>${esc(r.population)}</td><td>${esc(r.contrast)}</td><td>${esc([r.adjustmentType,r.adjustment].filter(Boolean).join(', '))}</td><td>${esc(r.source)}</td></tr>`).join('')}</tbody></table>
        ${a.reportedMixReason ? `<div class="note spaced">${esc(a.reportedMixReason)}</div>` : ''}` : ''}
      ${a.measure === 'PFT' ? `<div class="note" data-ui-help>${FT_WARNING}</div>` : ''}` });
    showPooledPower(el, a);
    el.querySelector('#forestHost').hidden = false;
    // Rows are found by the study each came from; a label two rows share opens neither.
    const paperOf = i => a.papers?.[i] || (() => { const m = units.filter(u => u.label === a.labels?.[i]); return m.length === 1 ? m[0].paper.id : null; })();
    // Paged from the result's own numbers; the R figure is the download and the fallback for a result drawn before them.
    // The project's figure style decides the drawing: the house forest, or RevMan Web's layout when the style sidecar assigns
    // `asd-revman` to forests (lib/revman-forest.mjs). The sidecar is read once per project and the figure redrawn when it says so.
    const forestOpts = { rSvg: a.svg || null, labels: a.labels, study: paperOf, open: pid => openStudy(ctx, pid), whole: a.svg ? async () => a.svg : null };
    const pico = get().protocol?.pico || {};
    const revman = { experimental: pico.intervention || 'Experimental', control: pico.comparator || 'Control', favours: [`Favors ${pico.intervention || 'experimental'}`, `Favors ${pico.comparator || 'control'}`] };
    const mountStyled = style => mountForest(el, 'forest', a, { ...forestOpts, ...(style ? { style, revman } : {}) });
    const cached = forestStyleCache?.key === (get().project?.id || '') ? forestStyleCache.tokens : null;
    mountStyled(cached?.id === 'asd-revman' ? cached : null);
    if (!cached) forestStyleOf().then(t => { if (t?.id === 'asd-revman' && el.isConnected && el.querySelector('#forest')) mountStyled(t); }).catch(() => {});
    const fh = el.querySelector('#funnelHost'); if (fh) { fh.hidden = !hasFunnel(a); if (!fh.hidden) mountFunnel(el, 'funnel', a, { study: paperOf, open: pid => openStudy(ctx, pid) }); }
    const sh = el.querySelector('#sensHost'); if (sh) { const panels = sensitivityPanels(a); sh.innerHTML = panels ? extraSection({ id: 'sens', title: 'Sensitivity analyses', body: panels }) : ''; wireSensitivity(sh, a); }
    mountExtras(el.querySelector('#extrasHost'), ctx, a, slot);
    const mh = el.querySelector('#modHost');
    if (mh) {
      const vec = v => Array.isArray(v) ? v : Array.isArray(v?.values) ? v.values : v == null ? [] : [v];
      mh.hidden = !a.mod_kind;
      if (a.mod_kind === 'group') {
        const lv = vec(a.mod_levels), k = vec(a.mod_k), est = vec(a.mod_est), lo = vec(a.mod_lo), hi = vec(a.mod_hi), i2 = vec(a.mod_i2);
        mh.querySelector('h2').textContent = `Subgroups by ${a.moderatorLabel}`;
        const ms = moderatorStat(a); mh.querySelector('.meta').innerHTML = differLine('subgroups', `${ms.name} = ${f(a.qm)}, df = ${ms.df}`, a.qmp, f(a.qmp, 3));
        mh.querySelector('.panel-body').innerHTML = subgroupTable({ key: `${slot}-${a.moderatorLabel}`, levels: lv, counts: [{ label: 'k', values: k }],
          est: { label: `Pooled ${a.measure}`, values: est, text: i => `${f(est[i])} [${f(lo[i])}, ${f(hi[i])}]` }, i2 });
      } else if (a.mod_kind === 'numeric') {
        mh.querySelector('h2').textContent = `Meta-regression on ${a.moderatorLabel}`;
        const ms = moderatorStat(a); mh.querySelector('.meta').innerHTML = `${esc(`Does the effect change with ${a.moderatorLabel}? ${ms.name} = ${f(a.qm)}, df = ${ms.df}, p = ${f(a.qmp, 3)}`)}${sigMark(sigOf(pNumber(a.qmp)))}`;
        mh.querySelector('.panel-body').innerHTML = `<table><tbody>
          <tr><th>${esc(a.measure)} per unit</th><td>${f(a.slope)} [${f(a.slope_lo)}, ${f(a.slope_hi)}]</td></tr>
          <tr><th>p vs no slope</th><td>${f(a.slope_p, 3)}</td></tr>
          ${a.r2 != null ? `<tr><th>R² (heterogeneity explained)</th><td>${f(a.r2, 1)}%</td></tr>` : ''}</tbody></table>`;
      }
    }
    wireDataTables(el, { say: ctx.say });
  }
}


/**
 * The characteristics table a clinical paper opens with: each variable
 * summarised over all patients and within each comparison group.
 *
 * Numeric variables use median (IQR) and a labelled full range; categorical
 * percentages use the variable's observed denominator. Tests remain named.
 */
function descriptives() {
  const rows = caseRows(), all = ipdColumns(), groupCol = roleColumn('group')?.id;
  // the columns Datasets' Table 1 offers (lib/column-choice.mjs offeredColumns): no paper wording, identifiers or code twins; a column with
  // one value stays ("all 109 No" is a characteristic)
  const offered = offeredIn(all, rows);
  const cols = all.filter(c => ['time', 'event', 'group'].includes(c.role) || c.id === groupCol || offered.has(c.id));
  const table = rows.length ? describe(rows, cols, groupCol) : null;
  return { rows, cols, groupCol, table, gs: table ? table.groups : [] };
}
/** The descriptives' part of the title bar: the patients and groups beside the title, the table's download in More. */
function describePage(title) {
  const { rows, table, gs } = descriptives(), nGroups = Math.max(0, gs.length - 1);
  return { title,
    actions: [], overflow: [{ id: 'd-csv', label: 'Download table', disabled: !table, run: descriptivesCsv }] };
}
function descriptivesCsv() {
  const { table, gs, groupCol } = descriptives();
  if (!table) return;
  const out = [['Variable', 'Level', ...gs, ...(groupCol ? ['p', 'Test'] : [])]];
  for (const r of table.rows) {
    if (r.kind === 'numeric') {
      out.push([r.column.name, 'median (IQR)',
        ...gs.map(g => medianIQR(r.slices.find(s => s.name === g))),
        ...(groupCol ? [r.test ? testP(r.test) : '', r.test?.test || ''] : [])]);
      out.push([r.column.name, 'range',
        ...gs.map(g => rangeOf(r.slices.find(s => s.name === g))),
        ...(groupCol ? ['', ''] : [])]);
    } else {
      r.levels.forEach((lv, i) => out.push([r.column.name, lv,
        ...gs.map(g => countPct(r.slices.find(s => s.name === g), lv)),
        ...(groupCol ? [i === 0 && r.test ? testP(r.test) : '',
                        i === 0 ? r.test?.test || '' : ''] : [])]));
    }
    out.push([r.column.name, 'observed n', ...gs.map(g => r.slices.find(s => s.name === g)?.n ?? 0), ...(groupCol ? ['', ''] : [])]);
    out.push([r.column.name, 'missing / invalid n', ...gs.map(g => r.slices.find(s => s.name === g)?.missing ?? 0), ...(groupCol ? ['', ''] : [])]);
  }
  downloadCsv(out, 'characteristics.csv');
}

function renderDescriptives(el, ctx) {
  const { rows, cols, groupCol, table, gs } = descriptives();
  const chartCols = rows.length ? chartableColumns(rows, cols).filter(c => c.id !== groupCol) : [];
  const col = chartCols.find(c => c.id === descCol) || chartCols[0];

  const variablePick = col ? `<select id="d-col" aria-label="Variable">${chartCols.map(c => `<option value="${esc(c.id)}"${c.id === col.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : '';
  el.innerHTML = `<div class="panel">
    <div class="panel-body tight">
      ${!table || !table.rows.length
        ? emptyState({ icon: 'table', title: 'No patient data', actions: [{ id: 'to-patients', label: 'Patient data', icon: 'patients' }] })
        : `<table class="desc"><thead><tr>
            <th class="grow" scope="col">Variable</th>
            ${gs.map(g => `<th class="num" scope="col">${esc(g)}<div class="meta">n = ${table.counts?.[g] ?? rows.length}</div></th>`).join('')}
            ${groupCol ? '<th class="num" scope="col" title="Whether the groups differ on this variable">p, groups differ</th>' : ''}</tr></thead>
          ${table.rows.map(r => descRow(r, gs, !!groupCol)).join('')}</table>
          ${(table.notes || []).map(note=>`<div class="note spaced">${esc(note)}</div>`).join('')}`}
    </div></div>
    ${col ? figurePanel({ title: 'Distribution', id: 'dist', extra: variablePick }) : ''}`;
  if (col) {
    showFigure(el, 'dist', patientColumnChart(rows, col), `distribution-${col.id}`);
    el.querySelector('#d-col').onchange = e => { descCol = e.target.value; renderDescriptives(el, ctx); };
  }

  el.querySelector('#to-patients')?.addEventListener('click', () => ctx.go('patients'));
}

// a variable's count is said only where data are missing: the column's head already gives its n (owner, 5 Dec 2026: calmer pages)
function descRow(r, gs, hasGroups) {
  const pCell = span => hasGroups
    ? `<td class="num" rowspan="${span}">${r.test ? `${testP(r.test)}<div class="meta" title="${
        esc(r.test.test)}${r.test.smallExpected > 0.2 ? ', expected counts below 5' : ''}"> ${
        esc(r.test.test)}</div>` : '—'}</td>`
    : '';
  if (r.kind === 'numeric') {
    const cell = g => {
      const s = r.slices.find(x => x.name === g);
      return `<td class="num">${medianIQR(s)}<div class="meta">Range: ${rangeOf(s)}</div>${s?.missing?`<div class="meta">n = ${s.n}; missing / invalid = ${s.missing}</div>`:''}</td>`;
    };
    return `<tbody class="desc-block"><tr class="desc-variable"><th class="grow" scope="row">${esc(r.column.name)}<div class="meta">Median (IQR)</div></th>
      ${gs.map(cell).join('')}${pCell(1)}</tr></tbody>`;
  }
  return `<tbody class="desc-block"><tr class="desc-variable"><th class="grow" scope="rowgroup">${esc(r.column.name)}<div class="meta">n (%)</div></th>
    ${gs.map(g=>{const s=r.slices.find(x=>x.name===g);return `<td class="num">${s?.missing ? `<span class="meta">n = ${s.n}; missing / invalid = ${s.missing}</span>` : ''}</td>`;}).join('')}${pCell(r.levels.length+1)}</tr>
    ${r.levels.map(lv => `<tr class="desc-level"><th class="grow" scope="row"><span class="lv">${esc(lv)}</span></th>
      ${gs.map(g => `<td class="num">${countPct(r.slices.find(x => x.name === g), lv)}</td>`).join('')}</tr>`).join('')}</tbody>`;
}
