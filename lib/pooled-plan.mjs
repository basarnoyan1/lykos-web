// What a pooled effect's Run computes before R (plan J7, I4, I5): the studies it pools, the result as it is kept, and the JavaScript pool
// where one gives metafor's numbers (lib/meta-general.mjs, meta-rare.mjs, meta-glmm.mjs). The Analysis page's Run (views/analysis.mjs) and a
// comparison's Run (views/analysis-comparative.mjs) build their R scripts around these plans; lib/auto-rerun.mjs keeps the JavaScript result
// of a pooled effect whose inputs changed. Pure over the state it is given: nothing here writes.
import { pooledInputs, zeroEvents, zeroEventsText } from './analysis-inputs.mjs';
import { lib_fields$moderatorCandidates as moderatorCandidates, lib_fields$valueFor as valueFor } from "../boot.mjs";
import { lib_effect_measures$inputFields as inputFields, lib_effect_measures$measureOf as measureOf } from "../boot.mjs";
import { lib_outcomes$PRIMARY as PRIMARY, lib_outcomes$outcomeById as outcomeById, lib_outcomes$fieldFor as fieldFor, lib_outcomes$timepointLabel as timepointLabel, lib_outcomes$analysisOf as analysisOf } from "../boot.mjs";
import { lib_multi_arm$multiArmText as multiArmText } from "../boot.mjs";
import { assumedRText } from './change-measures.mjs';
import { testFor, piFor, settingsOf } from './heterogeneity.mjs';
import { handlesGeneral, poolGeneral } from './meta-general.mjs';
import { handlesRare, poolRare, poolRareGroups } from './meta-rare.mjs';
import { poolGlmm, poolGlmmOR } from './meta-glmm.mjs';
import { levelsOf } from './contrast-r.mjs';
import { isContrast } from './contrast-counts.mjs';
import { contrastScript } from './contrast-r.mjs';
import { isHK, heterogeneityR } from './heterogeneity.mjs';
import { fitR, escArgs, eggerR, moderatorFitR, moderatorOutR, resultR } from './pooled-model.mjs';
import { glmmScript } from './glmm.mjs';
import { sensitivityR } from './sensitivity.mjs';
import { lib_effect_measures$backTransform as backTransform, lib_effect_measures$escalcName as escalcName, lib_effect_measures$isRatio as isRatio } from "../boot.mjs";
import { compactSvg } from './figure.mjs';

export const isRare = method => method === 'MH' || method === 'PETO';
export const METHOD_WORD = { REML: 'REML', DL: 'DerSimonian–Laird', EE: 'Common effect', MH: 'Mantel–Haenszel', PETO: 'Peto', GLMM: 'GLMM' };
const ARM_N = { binary: [1, 3], continuous: [2, 5] };

/**
 * The zero-event sentence of a Mantel–Haenszel or Peto pool: rare-event models pool the counts themselves, so the 0.5 correction touches only
 * the study estimates shown and, for Mantel–Haenszel, Q (metafor's rma.mh and rma.peto, add = 1/2, to = "only0"; checked in native metafor 5.2.1).
 * Rows with no events in either arm are left out and named, as for the other models.
 */
export function rareZeroText(method, measure, labels, { corrected = [], excluded = [] } = {}) {
  const name = i => labels[i] || `Row ${i + 1}`, list = ix => ix.map(name).join(', ');
  const parts = [`${method === 'MH' ? 'Mantel–Haenszel' : 'Peto'} pooled the counts without a continuity correction`];
  if (corrected.length) parts.push(`0.5 added to each cell of ${corrected.length} ${corrected.length === 1 ? 'study' : 'studies'} with a zero cell only for the study estimates shown${method === 'MH' ? ' and for Q' : ''} (${list(corrected)})`);
  if (excluded.length) parts.push(`${excluded.length} ${excluded.length === 1 ? 'study' : 'studies'} with no events in either arm not estimable for ${measure} and left out (${list(excluded)})`);
  return parts.join('; ');
}

/**
 * A pooled effect read from extraction fields (the Analysis page's Run): `{ ok: false, reason }`, or the plan: the rows pooled, the moderator
 * resolved, `build(res)` the result as kept from an engine's numbers, and `js` the JavaScript pool's numbers (null where only R gives them).
 * `strict`: a moderator that no longer resolves is a reason, not a pool without it (an automatic re-run must not change what was asked).
 */
export function pairwisePlan(s, slot, { measure, method, test: testIn, pi: piIn, moderator = '', strict = false }) {
  const inputs = pooledInputs(s, '', measure, slot), { units } = inputs;
  if (inputs.mix?.blocked) return { ok: false, reason: inputs.mix.reason || 'The rows mix kinds of estimate' };
  // Hartung–Knapp(–Sidik–Jonkman) only under a random-effects model (plan I5); rows with no events in either arm are not estimable for a ratio (plan I4)
  const rare = isRare(method), test = testFor(method, testIn), pi = piFor(method, piIn);
  const all = units.map(u => u.values), zero = zeroEvents(measure, all), used = zero.used.map(i => units[i]);
  const usedPapers = [...new Set(used.map(u => u.paper))];
  if (used.length < 2) return { ok: false, reason: `${used.length} estimable ${used.length === 1 ? 'row' : 'rows'}, two are needed` };
  const zeroText = method === 'GLMM' ? 'No continuity correction in the model; the study estimates drawn add 0.5 to a zero cell' : rare ? rareZeroText(method, measure, units.map(u => u.label), zero) : zeroEventsText(measure, units.map(u => u.label), zero);
  const modFound = moderator ? moderatorCandidates(s, usedPapers, inputFields(measure).map(f => fieldFor(f, slot))).find(m => m.field.id === moderator) : null;
  if (strict && moderator && !modFound) return { ok: false, reason: 'The moderator is no longer available' };
  const mod = modFound && rare && modFound.kind !== 'group' ? null : modFound;
  const modId = mod ? mod.field.id : '';
  const modVals = mod ? used.map(u => valueFor(s, u.paper.id, mod.field)) : [];
  const inputSnapshot = pooledInputs(s, modId, measure, slot).snapshot;
  const at = timepointLabel(s, slot), arms = multiArmText(s, usedPapers, measure);
  const outcomeName = `${outcomeById(s, slot).name}${at ? ` at ${at}` : ''}`;
  const byStudy = zero.used.map(i => all[i]), family = measureOf(measure).family;
  const participants = ARM_N[family] ? used.reduce((t, u) => t + ARM_N[family].reduce((n, i) => n + u.values[i], 0), 0) : null;
  // SMCR: the rows whose baseline–follow-up correlation was assumed, as a sentence the result keeps (lib/change-measures.mjs)
  const assumedR = assumedRText(measure, used.map(u => u.label), used.map((u, i) => (u.assumedR ? i : -1)).filter(i => i >= 0), inputs.assumedRValue);
  const build = res => ({ ...res, values: byStudy, measure, method, test, settings: settingsOf({ method, test, pi, measure }), labels: used.map(u => u.label), papers: used.map(u => u.paper.id),
    ...(family === 'reported' ? { reportedIdentities: used.map(u => ({ paperId: u.paper.id, ...u.identity, uncertainty: u.uncertainty, reported: u.raw })), reportedMixReason: inputs.mix.reason } : {}),
    ...(mod?.kind === 'group' ? { modValues: modVals.map(v => (v == null ? null : String(v))) } : {}), contrasts: used.map(u => u.contrast || ''), moderator: modId || '', moderatorLabel: mod?.field.label || '', inputSnapshot,
    zeroEvents: zeroText, excluded: zero.excluded.map(i => units[i].label), excludedValues: zero.excluded.map(i => all[i]),   // their counts, for a layout that prints them (lib/revman-forest.mjs)
    ...(participants != null ? { participants } : {}), ...(arms ? { multiArm: arms } : {}), ...(assumedR ? { assumedR, assumedRValue: inputs.assumedRValue } : {}),
    ...(slot === PRIMARY ? {} : { outcomeId: slot, outcomeName, ...(at ? { timepoint: at } : {}) }), at: new Date().toISOString() });
  // the JavaScript pool where it gives metafor's numbers (every measure but Freeman–Tukey, REML, DL or EE, z or Hartung–Knapp, subgroups or a
  // numeric moderator; checked against native metafor to 1e-9); Mantel–Haenszel and Peto likewise; the GLMM of a proportion to lme4's 5e-5
  const js = rare ? (!handlesRare({ measure, method }) ? null : mod ? poolRareGroups({ measure, method, values: byStudy, groups: modVals.map(String) }) : poolRare({ measure, method, values: byStudy }))
    : method === 'GLMM' ? poolGlmm(byStudy, { mod: mod ? { kind: mod.kind, values: modVals } : null })
    : handlesGeneral({ measure, method, test, pi })
      ? poolGeneral({ measure, method, test, pi, values: byStudy, mod: !mod ? null : mod.kind === 'group' ? { kind: 'group', values: modVals.map(v => String(v)) } : { kind: 'numeric', values: modVals } })
      : null;
  return { ok: true, measure, method, inputs, units, all, zero, used, usedPapers, rare, test, pi, mod, modId, modVals, inputSnapshot, byStudy, family, build, js };
}

const methodLabel = m => ({ MH: 'Mantel–Haenszel', PETO: 'Peto', GLMM: 'GLMM' })[m] || m;
/** The R a pairwise plan's Run asks for (views/analysis.mjs; lib/auto-rerun.mjs runs it behind an automatic update): { packages, code }. */
export function pairwiseR(plan) {
  const { measure, method, rare, test, pi, all, zero, used, mod, modVals, byStudy } = plan;
  // a setting goes into R's source between quotes: a word, never text from a project file that could close the quote (security review, 30 Nov 2026)
  for (const [k, v] of Object.entries({ measure, method, test, pi })) if (v != null && v !== '' && !/^[A-Za-z][A-Za-z0-9_.-]{0,15}$/.test(String(v))) throw new Error(`${k} ${String(v).slice(0, 40)} is not a setting R knows`);
  // Hartung–Knapp(–Sidik–Jonkman): t-based intervals with a variance scaled by the residual heterogeneity (plan I5, inference method)
  const knha = isHK(test) ? `, test="${test}"` : '';
  // Mantel–Haenszel or Peto by subgroup: each level pooled the same way (rma.mh / rma.peto on its subset), and the test for subgroup
  // differences as RevMan computes it: Q across the levels' estimates with their inverse variances (rma(method = "EE") on them), G − 1 df
  const rareArgs = isRare(method) ? escArgs(measure, zero.used.map(i => all[i])) : '';
  const rareModR = !(mod && isRare(method)) ? '' : `g <- factor(c(${modVals.map(v => JSON.stringify(String(v))).join(',')}))
    lv <- levels(g)
    sub <- lapply(lv, function(l) ${method === 'MH' ? `rma.mh(${rareArgs}, measure="${escalcName(measure)}", subset=(g==l))` : `rma.peto(${rareArgs}, subset=(g==l))`})
    rg <- rma(yi=sapply(sub, function(m) m$beta[1]), sei=sapply(sub, function(m) m$se), method="EE")`;
  const modR = !mod ? '' : isRare(method) ? rareModR : moderatorFitR({ kind: mod.kind, values: modVals, method, test });
  const modOut = !mod ? '' : isRare(method)
    ? `, mod_kind = "group", mod_levels = lv, mod_k = sapply(sub, function(m) m$k), mod_est = sapply(sub, function(m) tf(m$beta[1])),
      mod_lo = sapply(sub, function(m) tf(m$ci.lb)), mod_hi = sapply(sub, function(m) tf(m$ci.ub)), mod_i2 = sapply(sub, function(m) m$I2),
      qm = rg$QE, qmp = rg$QEp, qm_df = length(lv) - 1`
    : moderatorOutR({ kind: mod.kind, ratio: isRatio(measure) });
  const labs = used.map(u => JSON.stringify(u.label)).join(',');
  const packages = method === 'GLMM' ? ['metafor', 'svglite', 'lme4'] : ['metafor', 'svglite'];
  const code = method === 'GLMM' ? glmmScript({ values: byStudy, labels: used.map(u => u.label), mod: mod ? { kind: mod.kind, values: modVals } : null, label: 'Proportion' }) : `
    ${fitR({ measure, method, test, values: byStudy })}
    ${mod && mod.kind === 'group' && !isRare(method) ? `
    g <- factor(c(${modVals.map(v => JSON.stringify(String(v))).join(',')}))
    lv <- levels(g); ns <- as.integer(table(g)[lv]); m <- length(lv)
    # rows count upward; the first level sits at the top: for each level a
    # header row, its studies, a polygon row, and a gap
    pos <- 1; polyrows <- integer(m); heads <- integer(m); rowsets <- vector("list", m)
    for (i in rev(seq_len(m))) { polyrows[i] <- pos; rowsets[[i]] <- seq(pos + 1, pos + ns[i]); heads[i] <- pos + ns[i] + 1; pos <- pos + ns[i] + 3 }
    rowsvec <- unlist(rowsets)
    svglite("/tmp/forest.svg", width=8.5, height=${1.8 + used.length * 0.42} + 0.6 * ${mod.levels.length})
    forest(r, slab=c(${labs}), header="Study", order=g, rows=rowsvec, ylim=c(-1.5, pos + 1),
           ${backTransform(measure) ? `atransf=${backTransform(measure)},` : ''} xlab="${measure}")
    subs <- lapply(lv, function(l) rma(yi, vi, data=d, subset=(g==l), method="${method}"${knha}))
    for (i in seq_len(m)) addpoly(subs[[i]], row=polyrows[i], mlab=paste0(lv[i], " (k = ", ns[i], ")"), ${backTransform(measure) ? `atransf=${backTransform(measure)},` : ''} cex=0.9)
    text(par("usr")[1], heads, lv, pos=4, font=4, cex=0.9)
    dev.off()` : `
    svglite("/tmp/forest.svg", width=8.5, height=${1.6 + used.length * 0.42})
    forest(r, slab=c(${labs}), header="Study",${rare ? ` mlab="${methodLabel(method)} model",` : ''}
           ${backTransform(measure) ? `atransf=${backTransform(measure)},` : ''} xlab="${measure}")
    dev.off()`}
    paste(readLines("/tmp/forest.svg"), collapse="\\n") -> svg
    # What a reader asks next: how wide the true effects spread (prediction
    # interval), whether small studies differ (funnel, Egger), and whether one
    # study carries the result (leave one out). Each needs enough studies;
    # what cannot be computed is returned as NULL, not as a number.
    tf <- function(x) ${backTransform(measure) ? `${backTransform(measure)}(x)` : 'x'}
    pr <- predict(r)
    ${heterogeneityR({ random: !rare && method !== 'EE', pi })}
    ${eggerR()}
    loo <- if (r$k >= 3) tryCatch(leave1out(r), error=function(e) NULL) else NULL
    num_or_null <- function(x) if (is.null(x) || length(x) == 0 || is.na(x[1])) NULL else x[1]
    ${modR}
    svglite("/tmp/funnel.svg", width=6, height=4.6)
    funnel(r, ${backTransform(measure) ? `atransf=${backTransform(measure)},` : ''} xlab="${measure}")
    dev.off()
    paste(readLines("/tmp/funnel.svg"), collapse="\\n") -> funnel_svg
    ${sensitivityR({ measure, labels: used.map(u => u.label), years: used.map(u => u.paper.year) })}
    ${resultR({ rare, method, modOut })}
    `;
  return { packages, code };
}
/** R's result as the pairwise Run keeps it: one funnel, the figures compacted, and how far the JavaScript pool differed (jsCheck). */
export function pairwiseFromR(plan, res) {
  // One funnel: the contour-enhanced one when it could be drawn, in place of the plain one.
  if (res.contour_svg) { res.funnel = res.contour_svg; delete res.contour_svg; }
  for (const k of ['svg', 'funnel', 'tf_svg', 'cumul_svg', 'baujat_svg']) if (res[k]) res[k] = compactSvg(res[k]);
  const { js } = plan, rel = (x, y) => (Number.isFinite(x) && Number.isFinite(y) ? Math.abs(x - y) / Math.max(Math.abs(y), 1e-12) : 0);
  return { ...plan.build(res), ...(js ? { engine: 'r', jsCheck: Math.max(...['estimate', 'lo', 'hi', 'tau2', 'i2', 'q', 'qp'].map(k => rel(js[k], res[k]))) } : {}) };
}

const sideNames = d => [d?.arms?.treated || 'Treated', d?.arms?.control || 'Control'];
const columnLabel = (s, d, id) => (s.templates || []).find(t => t.id === d?.template)?.columns.find(c => c.id === id)?.label || id;

/** A comparison of two arms read from a table's text (views/analysis-comparative.mjs runComparison): as pairwisePlan. */
export function comparisonPlan(s, oid, { measure: m, method: meth, test: testIn, pi: piIn, moderator: mod = '' }) {
  const d = outcomeById(s, oid)?.derived || null;
  const inputs = pooledInputs(s, mod, m, oid), { units } = inputs;
  const [tn, cn] = sideNames(d);
  const test = testFor(meth, testIn), pi = piFor(meth, piIn), totals = d?.totals !== false;
  // a study with no events in either arm is not estimable for a ratio: left out and named (lib/analysis-inputs.mjs)
  const zero = zeroEvents(m, units.map(u => u.values)), used = zero.used.map(i => units[i]);
  if (used.length < 2) return { ok: false, reason: `${used.length} estimable ${used.length === 1 ? 'study' : 'studies'}, two are needed` };
  const order = [...new Set((d?.subgroup?.levels || []).map(([, l]) => String(l)))];
  const rows = used.map(u => ({ label: u.label, study: u.paperId, values: u.values, level: u.subgroup }));
  const frozenName = outcomeById(s, oid).name, frozenModerator = mod ? columnLabel(s, d, mod) : '';
  const build = res => {
    const zeroText = isRare(meth) ? `${METHOD_WORD[meth]} pooled the counts without a continuity correction${zeroEventsText(m, units.map(u => u.label), zero) ? `; ${zeroEventsText(m, units.map(u => u.label), zero)}` : ''}` : zeroEventsText(m, units.map(u => u.label), zero);
    return { ...res, measure: m, method: meth, test, settings: settingsOf({ method: meth, test, pi, measure: m }), contrast: { treated: tn, control: cn },
      favours: [`Favors ${tn.toLowerCase()}`, `Favors ${cn.toLowerCase()}`], totals,
      values: used.map(u => u.values), labels: used.map(u => u.label), papers: used.map(u => u.paperId),
      sources: used.map(u => [u.treated.key, u.control.key]), items: used.map(u => [u.treated.item, u.control.item]),
      modValues: mod ? used.map(u => (u.subgroup == null ? null : String(u.subgroup))) : undefined, levelOrder: order,
      zeroEvents: zeroText, excluded: zero.excluded.map(i => units[i].label),
      participants: used.reduce((t, u) => t + u.values[1] + u.values[3], 0),
      moderator: mod, moderatorLabel: frozenModerator, inputSnapshot: inputs.snapshot,
      outcomeId: oid, outcomeName: frozenName, at: new Date().toISOString() };
  };
  const levels = mod ? levelsOf(rows, order) : [];
  const js = meth === 'GLMM' ? poolGlmmOR(used.map(u => u.values), { mod: levels.length >= 2 ? { kind: 'group', values: rows.map(r => (levels.includes(r.level) ? r.level : null)), levels } : null })
    : isRare(meth) ? (!handlesRare({ measure: m, method: meth }) ? null : levels.length >= 2
    ? poolRareGroups({ measure: m, method: meth, values: used.map(u => u.values), groups: rows.map(r => (levels.includes(r.level) ? r.level : null)), levels })
    : poolRare({ measure: m, method: meth, values: used.map(u => u.values) }))
    : handlesGeneral({ measure: m, method: meth, test, pi })
      ? poolGeneral({ measure: m, method: meth, test, pi, values: used.map(u => u.values),
        mod: mod ? { kind: 'group', values: rows.map(r => r.level), levels, unassigned: true } : null })
      : null;
  return { ok: true, measure: m, method: meth, moderator: mod, inputs, units, used, rows, order, levels, test, pi, build, js };
}
/** The R a comparison's Run asks for (lib/contrast-r.mjs contrastScript): { packages, code }. */
export function comparisonR(plan) {
  const { rows, measure, method, test, pi, moderator, order } = plan;
  const { code } = contrastScript({ rows, measure, method, test, pi, subgroups: !!moderator, order });
  return { packages: method === 'GLMM' ? ['metafor', 'svglite', 'lme4'] : ['metafor', 'svglite'], code };
}
/** R's result as a comparison's Run keeps it, behind its JavaScript result: the figures compacted, how far the two differed (jsCheck). */
export function comparisonFromR(plan, res) {
  for (const k of ['svg', 'funnel']) if (res[k]) res[k] = compactSvg(res[k]);
  const { js } = plan;
  if (!js) return plan.build(res);
  const vec = v => (Array.isArray(v) ? v : Array.isArray(v?.values) ? v.values : v == null ? [] : [v]);
  const rel = (x, y) => (Number.isFinite(x) && Number.isFinite(y) ? Math.abs(x - y) / Math.max(Math.abs(y), 1e-12) : 0);
  const jsCheck = Math.max(...['estimate', 'lo', 'hi', 'tau2', 'i2', 'q', 'qp', 'zval', 'pval'].map(k => rel(js[k], res[k])), ...vec(res.weights).map((w, i) => rel(js.weights[i], w)));
  return { ...plan.build(res), engine: 'r', jsCheck };
}

/** The settings a kept pooled result ran with, as its Run reads them (the page's choices start from these). */
export const keptSettings = a => ({ measure: a.measure, method: a.method, test: a.settings?.ci ?? a.test, pi: a.settings?.pi, moderator: a.moderator || '' });

/**
 * A kept pooled result run again on the inputs as they are now, by the JavaScript engines only: `{ result }` (kept as engine 'js'; what only R
 * gives, Egger, leave-one-out, the τ² interval and R's figures, is not in it), or `{ reason }` when it cannot be (two estimable studies are
 * needed, the moderator is gone, only R gives the model, or the outcome's counts come from a table's text as proportions: not run here).
 */
export function rerunPooled(s, slot) {
  const a = analysisOf(s, slot);
  if (!a) return { reason: 'No result' };
  const d = outcomeById(s, slot)?.derived || null;
  if (d && !isContrast(d)) return { reason: 'Proportions read from a table run from their page' };
  const plan = isContrast(d) ? comparisonPlan(s, slot, keptSettings(a)) : pairwisePlan(s, slot, { ...keptSettings(a), strict: true });
  if (!plan.ok) return { reason: plan.reason };
  if (!plan.js) return { reason: 'Only R gives this model' };
  const result = { ...plan.build(plan.js), engine: 'js' };
  // with the plan, so R can run the same step a Run runs behind its JavaScript result (pairwiseR or comparisonR, then pairwiseFromR or comparisonFromR)
  return (result.moderator || '') === (a.moderator || '') ? { result, plan, kind: isContrast(d) ? 'comparison' : 'pairwise' } : { reason: 'The moderator is no longer the one asked' };
}
