// The meta-analysis planner (the owner, 27 Nov 2026: "app should be like a meta analysis planner and advisor and should understand and
// detect what kind of analysis could benefit us the most based on the available extracted data or even extractable data"). Pure: it reads
// what is extracted and what could still be extracted, and ranks the analyses that would help the review most, each with its gain, its
// cost (the values to extract), and why. lib/analysis-advisor.mjs decides how each analysis is run; this module decides which are worth it.
//
//   planOpportunities(catalog)   { opportunities: [...] ranked, outcomes: [...], summary }
//   catalog = {
//     plan?,                                         the registered plan (lib/analysis-advisor.mjs) plus outcomes?: [id]
//     studies: [{ id, label?, fullText?: bool, patientLevel?: bool, kmCurve?: bool }],   the included studies
//     outcomes: [{ id, label, measure?, kind?, rows: [advisor rows], extractable: [studyId], unreported?: [studyId], primary?: bool }],
//                rows are usable now; extractable are studies whose values are missing but not marked "not reported" (a full text to
//                read); unreported are studies that do not report it (only their authors can give it); noFullText are studies
//                whose full text is not in the project yet
//     fields:   [{ key, label, type?: 'number'|'category', values: { studyId: value }, extractable: [studyId] }],
//     arms?:    [{ study, treatment }]                each study's arms by treatment, for a network
//   }
//   opportunity = { id, kind, title, outcome?, field?, score, gain: { text, ... }, cost: { values, studies }, status, posthoc, reasons }
//
// The score is weight × benefit / (1 + cost / 20): benefit 2 to 3 for an analysis that becomes estimable, six times the relative fall in the
// detectable difference for added precision, 2 for a new question (a network, dose-response, multivariate or IPD model); cost is the number of studies
// to extract; the weight is 1.5 for the primary outcome and 1.25 for another registered one. The ranking is a guide for where extraction time pays back, not a decision: registered analyses run whatever their score.
import { adviseDataset } from './dataset-advisor.mjs';
import { adviseMeta, detectableFrom, studyVariances, effectsOf, suggestMeasure, factsOf, kindOf, moderatorLevels, isNumericModerator,
  SMALL_STUDY_K, META_REG_PER_COVARIATE, SUBGROUP_MIN, CHE_RHO, POST_HOC, present, plural } from './analysis-advisor.mjs';

const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const uniq = a => [...new Set(a)];
// a registered or primary outcome counts more than a secondary one: the review exists to answer it
const score = (benefit, cost, weight = 1) => Math.round(100 * weight * benefit / (1 + cost / 20)) / 100;

/** What a set of rows supports: studies, the detectable difference (moderate τ²) and the analyses that are estimable. */
function capacity(rows, measure, rho = CHE_RHO) {
  const eff = effectsOf({ rows, measure }, measure).rows;
  const vs = studyVariances(eff, rho), k = vs.length;
  const mdd = k >= 2 ? detectableFrom(vs, measure) : null;
  return { k, vs, mdd, pool: k >= 2, smallStudy: k >= SMALL_STUDY_K, pi: k >= 3 };
}
/** The variances an outcome would have with `extra` more studies, each given the median study variance (a projection, said so). */
function projected(vs, extra) { const m = median(vs) ?? 0.1; return [...vs, ...Array(extra).fill(m)]; }

/** Every opportunity for one outcome: pool it, make it precise enough, reach a small-study test, and its moderators. */
function outcomeOpportunities(o, catalog, out) {
  const plan = catalog.plan, reg = !!plan?.registered, regOutcome = !plan?.outcomes || plan.outcomes.includes(o.id) || o.primary;
  const f = factsOf({ rows: o.rows, kind: o.kind, measure: o.measure });
  const measure = o.measure || suggestMeasure(f, { rows: o.rows })[0];
  const now = capacity(o.rows, measure);
  const extractable = uniq((o.extractable || []).filter(id => !o.rows.some(r => String(r.study) === String(id))));
  const after = extractable.length ? detectableFrom(projected(now.vs, extractable.length), measure) : null;
  const label = o.label || o.id, tag = { outcome: o.id, posthoc: reg && !regOutcome }, w = o.primary ? 1.5 : regOutcome && plan?.outcomes ? 1.25 : 1;
  const why = reg && !regOutcome ? [POST_HOC] : [];
  const summary = { id: o.id, label, measure, k: now.k, effects: o.rows.length, extractable: extractable.length, unreported: (o.unreported || []).length,
    mdd: now.mdd?.moderate ?? null, mddAfter: after?.moderate ?? null, registered: regOutcome };
  // an empty copy of an outcome another one of the same name holds (27 Nov 2026, the ASD review: two "Two-stage vs single-stage")
  const twin = !now.k && o.started === false && (catalog.outcomes || []).find(x => x !== o && (x.label || x.id) === label && x.rows.length);
  // a copy only when nothing tells them apart: an outcome read from a table's text, or one defined otherwise, is another outcome that
  // shares the name (the ASD review's o13 is the instrument-failure contrast a figure uses, o9 any failure): it is named, never removed
  const copy = twin && !o.derived && !twin.derived && (o.definition || '').trim() === (twin.definition || '').trim();
  if (twin) {
    const k = plural(uniq(twin.rows.map(r => String(r.study))).length, 'study', 'studies');
    out.push({ ...tag, id: `pool:${o.id}`, kind: 'pool', title: copy ? `Remove the empty copy of ${label}` : `Rename one of the two outcomes named ${label}`, score: score(0.5, 0, w), status: 'propose',
      gain: { text: copy ? 'The other outcome of this name holds the data' : 'Tables and figures name each outcome once' }, cost: { studies: 0 },
      reasons: [copy ? `${label} is in the outcomes twice. This copy has no values; the other has ${k}. Removing the copy keeps the outcome counted once.`
        : `Two outcomes are named ${label} but defined differently${o.definition ? ` (this one: ${o.definition})` : ''}. The other has ${k}; this one has no values yet. A name for each keeps the report unambiguous.`] });
    return summary;
  }
  // a review that pools within-arm changes keeps its data in the change syntheses (s.synthesis.change): an outcome here with no value of
  // its own is a name for one of them, not extraction to start (28 Nov 2026, the Sham review: eight "Start extracting" beside 130 pooled outcomes)
  if (!now.k && o.started === false && catalog.changePlan) return summary;
  if (!now.k && o.started === false && !catalog.patients) {
    const m = (o.maybe || []).length;
    out.push({ ...tag, id: `pool:${o.id}`, kind: 'pool', title: `Start extracting ${label}`, score: m >= 2 ? score(1, m, w) : 0, status: m >= 2 ? 'propose' : 'not-applicable',
      gain: { text: m >= 2 ? 'Becomes poolable if they report it' : 'Not started' }, cost: { studies: m },
      reasons: [`No study has a value for ${label} yet.${m >= 2 ? ` ${m} full texts could be read for it; if it is only a placeholder outcome, remove it from the protocol's outcomes.` : ''}`, ...why] });
    return summary;
  }
  if (!now.k && o.started === false && catalog.patients) {
    out.push({ ...tag, id: `pool:${o.id}`, kind: 'pool', title: `Pool ${label}`, score: 0, status: 'not-applicable', gain: { text: 'Not started' }, cost: { studies: extractable.length },
      reasons: [`No study has a value for ${label} yet, and the review pools patient-level data: its analyses are the patient table's, not a pooled ${measure}.`] });
    return summary;
  }
  if (now.k + extractable.length < 2) {
    out.push({ ...tag, id: `pool:${o.id}`, kind: 'pool', title: `Pool ${label}`, score: 0, status: 'not-applicable', gain: { text: 'Not estimable' },
      cost: { studies: extractable.length }, reasons: [`${plural(now.k, 'study', 'studies')} with data${extractable.length ? ` and ${extractable.length} to extract` : ''}: fewer than two, so nothing to pool. Report the studies narratively.`] });
    return summary;
  }
  if (!now.pool) {
    out.push({ ...tag, id: `pool:${o.id}`, kind: 'pool', title: `Extract ${label} to pool it`, score: score(2 + Math.min(1, (now.k + extractable.length - 2) / 3), extractable.length, w), status: 'propose',
      gain: { text: `Becomes poolable (${now.k} → ${now.k + extractable.length} studies)`, k: now.k, kAfter: now.k + extractable.length }, cost: { studies: extractable.length },
      reasons: [`${plural(now.k, 'study', 'studies')} with data now; ${extractable.length} more ${extractable.length === 1 ? 'has' : 'have'} the outcome in a full text still to extract.`, ...why] });
    return summary;
  }
  if (extractable.length && after && now.mdd) {
    const fall = 1 - after.moderate / now.mdd.moderate, ratio = !!now.mdd.ratio;
    const show = d => (ratio ? `ratio ${fmt(Math.exp(d))}` : fmt(d));
    out.push({ ...tag, id: `extract:${o.id}`, kind: 'precision', title: `Extract ${label} from ${plural(extractable.length, 'more study', 'more studies')}`,
      score: score(6 * fall, extractable.length, w), status: 'propose',
      gain: { text: `Detectable difference ${show(now.mdd.moderate)} → ${show(after.moderate)} (moderate τ²)`, mdd: now.mdd.moderate, mddAfter: after.moderate, fall, scale: now.mdd.scale },
      cost: { studies: extractable.length },
      reasons: [`${now.k} studies pooled now. ${extractable.length} more ${extractable.length === 1 ? 'reports' : 'report'} it and ${extractable.length === 1 ? 'is' : 'are'} not extracted yet; with them the smallest effect detectable with 80% power falls by ${Math.round(100 * fall)}%.`,
        'Projected with each new study given the median variance of the studies already extracted.'] });
  }
  const maybe = (o.maybe || []).length;
  if (maybe && now.k + extractable.length >= 1) {
    const got = detectableFrom(projected(now.vs.length ? now.vs : [0.1], maybe + extractable.length), measure), base = after || now.mdd;
    const fall = got && base ? 1 - got.moderate / base.moderate : 0;
    if (fall > 0) out.push({ ...tag, id: `check:${o.id}`, kind: 'check', title: `Check ${plural(maybe, 'full text')} for ${label}`, score: score(3 * fall, maybe, w), status: 'propose',
      gain: { text: `Up to ${Math.round(100 * fall)}% smaller detectable difference if they report it`, fall }, cost: { studies: maybe },
      reasons: [`${maybe} included ${maybe === 1 ? 'study has' : 'studies have'} nothing extracted for ${label} yet; whether ${maybe === 1 ? 'it reports' : 'they report'} it is not known, so the gain is halved.`, ...why] });
  }
  const unreported = (o.unreported || []).length, missingText = (o.noFullText || []).length;
  if (unreported && now.k >= 1) {
    const ask = detectableFrom(projected(now.vs, unreported + extractable.length), measure), base = after || now.mdd;
    const fall = ask && base ? 1 - ask.moderate / base.moderate : 0;
    out.push({ ...tag, id: `contact:${o.id}`, kind: 'contact', title: `Ask authors for ${label} (${plural(unreported, 'study', 'studies')})`,
      score: score(3 * fall, unreported * 2, w), status: 'propose', gain: { text: `${unreported} not reported; ${Math.round(100 * fall)}% smaller detectable difference if all reply`, fall },
      cost: { studies: unreported }, reasons: ['These studies measured the outcome but did not report it; their authors may give it (Cochrane Handbook 6.1.2). Replies are uncertain, so the score is halved.', ...why] });
  }
  if (missingText) {
    const got = now.k + extractable.length >= 1 ? detectableFrom(projected(now.vs.length ? now.vs : [0.1], missingText + extractable.length), measure) : null, base = after || now.mdd;
    const fall = got && base ? 1 - got.moderate / base.moderate : 0;
    out.push({ ...tag, id: `retrieve:${o.id}`, kind: 'retrieve', title: `Retrieve ${plural(missingText, 'full text')} for ${label}`, score: score(4.5 * fall, missingText, w), status: 'propose',
      gain: { text: `${missingText} included ${missingText === 1 ? 'study has' : 'studies have'} no full text in the project${fall ? `; ${Math.round(100 * fall)}% smaller detectable difference if ${missingText === 1 ? 'it reports' : 'they report'} the outcome` : ''}`, fall },
      cost: { studies: missingText }, reasons: ['Their values cannot be read until the full text is retrieved; whether they report the outcome is not known, so the gain is discounted by a quarter.'] });
  }
  if (!now.smallStudy && now.k + extractable.length >= SMALL_STUDY_K)
    out.push({ ...tag, id: `small-study:${o.id}`, kind: 'estimable', title: `Reach a small-study test for ${label}`, score: score(2.5, SMALL_STUDY_K - now.k, w), status: 'propose',
      gain: { text: `Funnel test becomes possible (${now.k} → ${now.k + extractable.length} studies)` }, cost: { studies: SMALL_STUDY_K - now.k },
      reasons: [`${SMALL_STUDY_K} studies are needed for a funnel test; extracting ${SMALL_STUDY_K - now.k} of the ${extractable.length} extractable studies reaches it.`, ...why] });

  // moderators: those coded now, and those a field could give if extracted
  const inRows = new Set(o.rows.map(r => String(r.study)));
  for (const fd of catalog.fields || []) {
    const rows = o.rows.map(r => ({ ...r, moderators: { ...(r.moderators || {}), [fd.key]: fd.values?.[r.study] } }));
    const coded = new Set(rows.filter(r => present(r.moderators[fd.key])).map(r => String(r.study))).size;
    const more = (fd.extractable || []).filter(id => inRows.has(String(id)) && !present(fd.values?.[id])).length;
    const numeric = fd.type === 'number' || (fd.type == null && isNumericModerator(rows, fd.key));
    const isReg = (plan?.subgroups || []).includes(fd.key) || (plan?.metaRegression || []).includes(fd.key);
    const regTag = { ...tag, field: fd.key, posthoc: reg && (!isReg || !regOutcome) };
    const regWhy = regTag.posthoc ? [POST_HOC] : [];
    if (numeric) {
      const lvls = uniq(rows.map(r => r.moderators[fd.key]).filter(present).map(Number));
      if (coded >= META_REG_PER_COVARIATE) out.push({ ...regTag, id: `metareg:${o.id}:${fd.key}`, kind: 'moderator', title: `Meta-regression of ${label} on ${fd.label || fd.key}`,
        score: score(2, 0, w), status: isReg || !reg ? 'run' : 'propose', gain: { text: `${coded} studies coded` }, cost: { studies: 0 },
        reasons: [`${coded} studies give ${fd.label || fd.key}: enough for one covariate.`, ...regWhy] });
      else if (coded + more >= META_REG_PER_COVARIATE) out.push({ ...regTag, id: `metareg:${o.id}:${fd.key}`, kind: 'moderator', title: `Extract ${fd.label || fd.key} for a meta-regression of ${label}`,
        score: score(3, META_REG_PER_COVARIATE - coded, w), status: 'propose', gain: { text: `Meta-regression becomes possible (${coded} → ${coded + more} studies)` },
        cost: { studies: META_REG_PER_COVARIATE - coded }, reasons: [`${coded} of ${now.k} pooled studies give it; ${more} more could from their full texts.`, ...regWhy] });
      if (/dose|mg|intensity|session|frequency|duration/i.test(`${fd.key} ${fd.label || ''}`) && lvls.length >= 3 && coded >= 5)
        out.push({ ...regTag, id: `dose:${o.id}:${fd.key}`, kind: 'model', title: `Dose-response of ${label} by ${fd.label || fd.key}`, score: score(2, 0, w), status: 'propose',
          gain: { text: `${lvls.length} distinct levels across ${coded} studies` }, cost: { studies: 0 },
          reasons: ['A dose-response meta-analysis (a restricted cubic spline over each study\'s dose categories, as dosresmeta) asks whether more is better, which a single pool cannot; Datasets runs it from a table of doses and relative risks.', ...regWhy] });
      continue;
    }
    const lv = moderatorLevels(rows, fd.key), usable = Object.keys(lv).filter(v => lv[v] >= SUBGROUP_MIN);
    if (usable.length >= 2) {
      if (isReg || now.k >= SMALL_STUDY_K) out.push({ ...regTag, id: `subgroup:${o.id}:${fd.key}`, kind: 'moderator', title: `Subgroups of ${label} by ${fd.label || fd.key}`,
        score: score(isReg ? 2 : 1, 0, w), status: isReg || !reg ? 'run' : 'propose', gain: { text: Object.entries(lv).map(([v, n]) => `${v} ${n}`).join(', ') }, cost: { studies: 0 },
        reasons: [`Levels with at least ${SUBGROUP_MIN} studies: ${usable.join(', ')}.`, ...regWhy] });
    } else if (more && (isReg || coded + more >= 2 * SUBGROUP_MIN))
      out.push({ ...regTag, id: `subgroup:${o.id}:${fd.key}`, kind: 'moderator', title: `Extract ${fd.label || fd.key} for subgroups of ${label}`, score: score(isReg ? 3 : 1.5, more, w),
        status: 'propose', gain: { text: `${coded} → up to ${coded + more} studies coded` }, cost: { studies: more },
        reasons: [`${coded} pooled studies give ${fd.label || fd.key}; ${more} more could. Two levels with ${SUBGROUP_MIN} studies each are needed.`, ...regWhy] });
  }

  // time course: several timepoints in several studies
  const tpStudies = Object.values(o.rows.reduce((m, r) => { if (present(r.timepoint)) (m[r.study] ||= new Set()).add(r.timepoint); return m; }, {})).filter(s => s.size > 1).length;
  if (tpStudies >= 3) out.push({ ...tag, id: `time:${o.id}`, kind: 'model', title: `Time course of ${label}`, score: score(2, 0, w), status: reg ? 'propose' : 'run',
    gain: { text: `${tpStudies} studies with repeated timepoints` }, cost: { studies: 0 },
    reasons: ['Timepoints nested in studies (a multilevel model with time as a moderator, CR2) uses every measurement instead of choosing one.', ...why] });
  return summary;
}

/** The ranked plan. */
export function planOpportunities(catalog) {
  const out = [], plan = catalog.plan, reg = !!plan?.registered;
  const outcomes = (catalog.outcomes || []).map(o => outcomeOpportunities(o, catalog, out));

  // multivariate: outcomes of one measure family measured in the same studies; the best pair is proposed, the others counted (27 Nov 2026,
  // the ASD review: 15 pair items crowded the list)
  const pooled = (catalog.outcomes || []).map(outcome => ({
    outcome, kind: kindOf(outcome), studies: new Set(outcome.rows.map(row => String(row.study))),
  })).filter(entry => entry.studies.size >= 2);
  const pairs = [];
  for (let i = 0; i < pooled.length; i++) for (let j = i + 1; j < pooled.length; j++) {
    const a = pooled[i], b = pooled[j];
    if (a.kind !== b.kind) continue;
    let both = 0;
    for (const study of a.studies) if (b.studies.has(study)) both++;
    const onlyOne = a.studies.size + b.studies.size - 2 * both;
    if (both >= 3 && onlyOne >= 2) pairs.push({ a: a.outcome, b: b.outcome, both, onlyOne, gain: Math.min(1, onlyOne / Math.max(a.studies.size, b.studies.size)) });
  }
  pairs.sort((x, y) => y.gain - x.gain || y.both - x.both);
  if (pairs.length) {
    const p = pairs[0], name = o => o.label || o.id;
    out.push({ id: `multivariate:${p.a.id}:${p.b.id}`, kind: 'model', title: `Multivariate model of ${name(p.a)} and ${name(p.b)}`, score: score(2 * p.gain, 0), status: 'propose', posthoc: reg, cost: { studies: 0 },
      gain: { text: `${p.both} studies report both, ${p.onlyOne} only one: each pool borrows strength from the other${pairs.length > 1 ? `; ${plural(pairs.length - 1, 'other pair')} also ${pairs.length === 2 ? 'qualifies' : 'qualify'}` : ''}` },
      pairs: pairs.map(x => [x.a.id, x.b.id]),
      reasons: ['A bivariate random-effects model (Riley 2009) uses the correlation between outcomes; the within-study correlation is assumed and varied.', ...(reg ? [POST_HOC] : [])] });
  }

  // network: three or more treatments joined by the studies' arms
  const arms = catalog.arms || [];
  const treatments = uniq(arms.map(a => a.treatment).filter(present));
  if (treatments.length >= 3) {
    const byStudy = Object.values(arms.reduce((m, a) => { (m[a.study] ||= new Set()).add(a.treatment); return m; }, {})).map(s => [...s]).filter(s => s.length >= 2);
    const edges = new Set(byStudy.flatMap(s => s.flatMap((x, i) => s.slice(i + 1).map(y => [x, y].sort().join('|')))));
    const { components, largest } = connectivity(treatments, [...edges].map(e => e.split('|')));
    if (largest >= 3) out.push({ id: 'network', kind: 'model', title: `Network meta-analysis of ${largest} treatments`, score: score(2 + (edges.size >= largest ? 0.5 : 0), 0), status: 'propose',
      posthoc: reg && !plan?.network, cost: { studies: 0 }, gain: { text: `${treatments.length} treatments, ${edges.size} direct comparisons, ${plural(components, 'connected part')}` },
      reasons: [`Treatments compared directly and indirectly in one model (frequentist NMA), ranked with their uncertainty.`,
        edges.size >= largest ? 'There are closed loops, so direct and indirect evidence can be checked for consistency (node splitting).' : 'No closed loop yet: consistency cannot be checked.',
        ...(components > 1 ? ['The network is disconnected: only the largest part can be analyzed.'] : []), ...(reg && !plan?.network ? [POST_HOC] : [])] });
  }

  // the pooled patient table: what lib/dataset-advisor.mjs proposes for it
  if (catalog.patients?.rows?.length) {
    const d = adviseDataset(catalog.patients, { plan: plan?.registered ? { registered: true, analyses: plan.patientAnalyses || [] } : null });
    const top = d.proposals.filter(p => p.kind !== 'note' && p.kind !== 'table1').slice(0, 6);
    if (top.length) out.push({ id: 'patients', kind: 'model', title: `Analyze the patient table (${plural(catalog.patients.rows.length, 'patient')})`, score: score(2.5, 0), status: 'propose',
      posthoc: reg && !(plan.patientAnalyses || []).length, cost: { studies: 0 }, proposals: d.proposals,
      gain: { text: top.map(p => p.title).join('; ') },
      reasons: ['The patient-level analyses the table supports, each chosen from the types and values of its columns.', ...(reg && !(plan.patientAnalyses || []).length ? [POST_HOC] : [])] });
  }
  // individual participant data
  const ipd = catalog.patients ? 0 : (catalog.studies || []).filter(s => s.patientLevel).length, km = (catalog.studies || []).filter(s => s.kmCurve && !s.patientLevel).length;
  if (catalog.changePlan) out.push({ id: 'change-explore', kind: 'model', title: 'Ask subgroup, sensitivity and power questions of the change syntheses', score: score(3, 0), status: 'run', posthoc: false, cost: { studies: 0 },
    gain: { text: 'Syntheses › Explore' }, reasons: ['This review pools within-arm changes. Explore splits them by any field, leaves trials out, and gives each difference with its p value and the difference it could detect. A split the plan does not name is marked post hoc.'] });
  if (ipd >= 2) out.push({ id: 'ipd', kind: 'model', title: 'One-stage IPD meta-analysis', score: score(2, 0), status: 'propose', posthoc: reg, cost: { studies: 0 },
    gain: { text: `${ipd} studies with patient-level data` }, reasons: ['Participant-level covariates and their interactions with treatment, without ecological bias (Riley et al. 2010).', ...(reg ? [POST_HOC] : [])] });
  if (km >= 2) out.push({ id: 'km-ipd', kind: 'model', title: 'Reconstruct IPD from Kaplan–Meier curves', score: score(2, km), status: 'propose', posthoc: reg, cost: { studies: km },
    gain: { text: `${km} studies with digitisable curves` }, reasons: ['Curves digitised and reconstructed (Guyot et al. 2012) give hazard ratios and restricted mean survival where only curves are reported.', ...(reg ? [POST_HOC] : [])] });

  out.sort((a, b) => (b.status !== 'not-applicable') - (a.status !== 'not-applicable') || b.score - a.score || a.id.localeCompare(b.id));
  const open = out.filter(x => x.status !== 'not-applicable');
  return { opportunities: out, outcomes, summary: { count: open.length, extract: open.filter(x => x.cost?.studies > 0).length,
    text: open.length ? `${plural(open.length, 'opportunity', 'opportunities')}; best: ${open[0].title}.` : 'Nothing more the data can support yet.' } };
}

/** Components of a graph and the size of the largest. */
export function connectivity(nodes, edges) {
  const parent = new Map(nodes.map(n => [n, n])), find = x => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)));
  for (const [a, b] of edges) if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b));
  const size = {}; for (const n of nodes) size[find(n)] = (size[find(n)] || 0) + 1;
  const linked = Object.values(size);
  return { components: linked.length, largest: Math.max(0, ...linked) };
}

const COST_VERB = { contact: 'ask', retrieve: 'retrieve', check: 'read', 'km-ipd': 'digitise' };
const costVerb = x => COST_VERB[x.kind] || COST_VERB[x.id] || (x.kind === 'pool' && x.title.startsWith('Start') ? 'read' : 'extract');
const fmt = x => (x == null ? '—' : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(2));

/** One outcome's full advice: how to analyse it (lib/analysis-advisor.mjs) and what would strengthen it. */
export function adviseOutcome(catalog, outcomeId) {
  const o = (catalog.outcomes || []).find(x => x.id === outcomeId);
  if (!o) return null;
  // each outcome carries its own measure: in a registered review it is the registered one for that outcome, not the project default
  const plan = catalog.plan ? { ...catalog.plan, ...(o.measure ? { measure: o.measure } : {}) } : null;
  return { advice: adviseMeta({ rows: o.rows, kind: o.kind, measure: o.measure, plan }),
    ...(({ opportunities, summary }) => ({ opportunities, summary }))(planOpportunities({ ...catalog, outcomes: [o], patients: null })) };
}

/** The ranked list as Markdown. */
export function opportunitiesMarkdown({ opportunities, summary }) {
  const open = opportunities.filter(x => x.status !== 'not-applicable');
  return [summary.text, '', ...open.map((x, i) => `${i + 1}. **${x.title}**${x.posthoc ? ' (post hoc)' : ''}: ${x.gain.text}${x.cost?.studies ? `; ${plural(x.cost.studies, 'study', 'studies')} to ${costVerb(x)}` : ''}. ${x.reasons.join(' ')}`)].join('\n');
}
