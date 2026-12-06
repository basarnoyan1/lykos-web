// Full-text eligibility under several candidate rules at once (2026-10-27: the app's models asked which studies to include under which
// criteria). A model, or any reviewer who writes the same JSON, does not judge a rule: it establishes facts about the
// study's own patients (the construct, staging, deformity, the population), each yes / no / unclear with verbatim quotes. The rules are
// then evaluated by code from those facts, so every rule is applied to every study the same way, and two reviewers can be compared fact by
// fact. Rules are configuration (a JSON file), written in disjunctive form over facts:
//   { "facts": [{ "id", "text" }], "general": ["adult", "!excluded_population"], "rules": [{ "id", "name", "text", "any": [["a", "b"], ["c"]] }],
//     "thresholds": [{ "fact": "deformity", "any": [{ "measure": "cobb", "op": ">=", "value": 10, "unit": "°" }, …], "decides": false }] }
// A rule includes when every general literal holds and one of its groups holds entirely; "!x" is the negation of fact x. Three-valued
// (Kleene) logic: an unclear fact can make a rule unsure, never include.
// A threshold (28 Oct 2026: Cobb ≥10°, PI–LL >10°, SVA >40 mm, PT >20° were judged by the models as yes / no facts) is checked by code
// against the alignment values the reviewer listed: yes when one value meets a criterion, no when every criterion was assessed and none meets it,
// unclear when a missing or unreadable measurement could change the result. It is shown beside the reviewer's answer; with "decides": true it replaces that answer when it is not unclear.
import { designCriterion, phaseInstruction, phaseReviewReasons } from './screen-design.mjs';
import { containsScreeningQuote, recommendationFor } from './screen-confidence.mjs';
import { textForSweep } from './rob-sweep.mjs';

const verifiedLocation = q => q.found === true && !q.ocr && q.reportedPage == null && !q.ambiguousPage;
const verifiedQuote = q => verifiedLocation(q) && String(q.text || '').trim().length >= 8;
const rulesOf = r => (r?.read ? r : readRules(r));
export const ANSWERS = Object.freeze(['yes', 'no', 'unclear']);
export const ELIG_PROMPT_V = 2;
const VERDICT = { yes: 'include', no: 'exclude', unclear: 'unsure' };

/** The rules file checked: answers { facts, general, rules, problems } (problems: unknown facts, empty groups, duplicate ids). */
export function readRules(cfg) {
  const problems = [], facts = (cfg?.facts || []).map(f => ({ id: String(f.id || '').trim(), text: String(f.text || '').trim() })).filter(f => f.id);
  const ids = new Set(facts.map(f => f.id));
  if (ids.size !== facts.length) problems.push('a fact id is used twice');
  const known = lit => { const id = String(lit).replace(/^!/, ''); if (!ids.has(id)) problems.push(`unknown fact ${id}`); return String(lit); };
  const general = (cfg?.general || []).map(known);
  const seen = new Set(), rules = (cfg?.rules || []).map(r => {
    const id = String(r.id || '').trim();
    if (!id || seen.has(id)) problems.push(`rule id ${id || '(none)'} missing or used twice`); seen.add(id);
    const any = (r.any || []).map(g => (Array.isArray(g) ? g : [g]).map(known));
    if (!any.length || any.some(g => !g.length)) problems.push(`rule ${id}: an empty group`);
    return { id, name: String(r.name || id), text: String(r.text || ''), any, general: r.general === false ? [] : general };
  });
  const OPS = ['>=', '>', '<=', '<'];
  const thresholds = (cfg?.thresholds || []).map(t => {
    const fact = String(t.fact || '').trim();
    if (!ids.has(fact)) problems.push(`threshold: unknown fact ${fact || '(none)'}`);
    const any = (t.any || []).map(c => ({ measure: String(c.measure || '').trim().toLowerCase(), op: String(c.op || '>='), value: typeof c.value === 'number' || typeof c.value === 'string' && c.value.trim() ? Number(c.value) : NaN, unit: String(c.unit || '') }));
    if (!any.length) problems.push(`threshold ${fact}: no criterion`);
    for (const c of any) if (!c.measure || !OPS.includes(c.op) || !Number.isFinite(c.value)) problems.push(`threshold ${fact}: a criterion needs measure, op (${OPS.join(' ')}) and a number`);
    return { fact, any, decides: t.decides === true };
  });
  return { read: true, facts, general, rules, thresholds, problems };
}

/** The full text with its pages marked ("[page 3]"), from pdftotext's form feeds, then as a sweep reads it (references left out, cut). */
export function textForEligibility(text, max = 90000) {
  const pages = String(text || '').split('\f');
  const marked = pages.length > 1 ? pages.map((p, i) => (p.trim() ? `[page ${i + 1}]\n${p}` : '')).filter(Boolean).join('\n') : String(text || '');
  return textForSweep(marked, max);
}

/** The messages for one study: instructions and facts first (the same for every study and model), the text, then the study's name. */
export function eligibilityPrompt({ rules, study, text, max = 90000 }) {
  const R = rulesOf(rules);
  // the values the rules' thresholds are checked against (28 Oct 2026, the spine review: Cobb angle, PI–LL …); a project whose rules have no
  // thresholds is asked for none (17 Nov 2026: the sham review's prompt asked every study for spine alignment values)
  const measures = [...new Set((R.thresholds || []).flatMap(t => (t.any || []).map(c => String(c.measure || '').split('|').filter(Boolean).join(' or '))).filter(Boolean))].join(', ');
  const system = `You are an experienced systematic reviewer establishing facts about one study from its full text, for an eligibility decision made later by fixed rules.
Answer every fact about the patients of THIS study (not the literature it cites, not the Discussion's general remarks, not a single illustrative case), and where a fact names one arm, about that arm only.
Each answer is "yes", "no" or "unclear": yes when the text shows it, no when the text shows otherwise or the study plainly cannot have it, unclear when the text does not settle it. Give a reason of one or two sentences and up to three quotes copied exactly from the text, each with the page from the nearest "[page N]" mark. Never invent or tidy a quote.${R.facts.some(designCriterion) ? '\n' + phaseInstruction : ''}${measures ? `\nAlso list every value the text reports before the intervention for ${measures}, with its arm and whether it describes that arm or the whole cohort.` : ''}
Reply with one JSON object only: {"facts": {"<fact id>": {"answer": "yes|no|unclear", "why": "<reason>", "quotes": [{"text": "<verbatim>", "page": <number or null>}]}}, "values": [{"measure": "<name>", "value": "<as printed>", "arm": "<arm>", "level": "arm|cohort", "quote": "<verbatim>", "page": <number or null>}]}`;
  const list = R.facts.map(f => `- ${f.id}: ${f.text}`).join('\n');
  const user = `Facts to establish:\n${list}\n\nFull text:\n${textForEligibility(text, max)}\n\nStudy: ${study}`;
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

/** A reviewer's reply (text or object) read as far as it is right: { facts: { id: { answer, why, quotes } }, values, problems }. */
export function parseEligibility(raw, rules) {
  const R = rulesOf(rules);
  let o = raw;
  if (typeof raw === 'string') { const m = raw.match(/\{[\s\S]*\}/); try { o = JSON.parse(m ? m[0] : raw); } catch { return { facts: {}, values: [], problems: ['not JSON'] }; } }
  const src = o?.facts || {}, facts = {}, problems = [];
  const quotes = qs => (Array.isArray(qs) ? qs : []).slice(0, 5).map(q => (typeof q === 'string' ? { text: q } : { text: String(q?.text || ''), ...(q?.page != null && q.page !== '' ? { page: Number(q.page) || q.page } : {}) })).filter(q => q.text.trim());
  for (const f of R.facts) {
    const x = src[f.id];
    if (!x) { problems.push(`${f.id}: missing`); continue; }
    const a = String(x.answer ?? x).trim().toLowerCase();
    if (!ANSWERS.includes(a)) { problems.push(`${f.id}: answer "${x.answer}" is not yes, no or unclear`); continue; }
    facts[f.id] = { answer: a, why: String(x.why || '').trim().slice(0, 1200), quotes: quotes(x.quotes) };
  }
  const values = (Array.isArray(o?.values) ? o.values : []).slice(0, 40).map(v => ({ measure: String(v?.measure || ''), value: String(v?.value ?? ''), arm: String(v?.arm || ''), level: v?.level === 'cohort' ? 'cohort' : 'arm', quote: String(v?.quote || ''), ...(v?.page != null && v.page !== '' ? { page: Number(v.page) || v.page } : {}) })).filter(v => v.measure && v.value);
  return { facts, values, problems };
}

const norm = t => String(t || '').normalize('NFKC').replace(/[‐-―−]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/-\s*\n\s*/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
/**
 * Marks each quote (facts and values) found in the full text or not, whitespace and dashes aside; answers how many were not found. A quote on
 * a page read by text recognition (`ocrPages`, tools/fulltext.mjs ocrPagesOf) is marked `ocr` with that page, counted apart in quotesOcr.
 */
export function checkEligibilityQuotes(review, text, ocrPages = []) {
  const pages = String(text || '').split('\f').map(norm), ocrPagesSet = new Set(ocrPages.map(Number));
  const designReview = phaseReviewReasons(textForSweep(text, Infinity));
  if (designReview.length) review.designReview = designReview;
  else delete review.designReview;
  let missing = 0, ocr = 0;
  const check = (q, quote) => {
    const needle = norm(quote), reported = q.reportedPage ?? (q.ambiguousPage ? null : q.page);
    const cited = Number(reported);
    let page = null;
    delete q.ambiguousPage;
    if (reported != null && pages.length > 1 && containsScreeningQuote(pages[cited - 1] || '', needle)) {
      page = cited;
    } else {
      const matches = [];
      for (let i = 0; i < pages.length; i++) if (containsScreeningQuote(pages[i], needle)) matches.push(i + 1);
      if (matches.length === 1) page = matches[0];
      else if (matches.length > 1) { q.ambiguousPage = true; page = matches.find(n => ocrPagesSet.has(n)) || matches[0]; }
    }
    q.found = page != null;
    if (!q.found) missing++;
    if (q.found && pages.length > 1) {
      q.page = page;
      if (reported != null && cited !== page) q.reportedPage = reported;
      else delete q.reportedPage;
    }
    const sourcePage = pages.length > 1 ? page : (Number(q.page) || page);
    if (q.found && ocrPagesSet.has(sourcePage)) { q.ocr = true; q.page = sourcePage; ocr++; }
    else delete q.ocr;
  };
  for (const f of Object.values(review.facts || {})) {
    delete f.supported;
    for (const q of f.quotes || []) check(q, q.text);
  }
  for (const v of review.values || []) {
    delete v.quotedValue;
    delete v.numberFound;
    if (!v.quote) { v.found = false; continue; }
    check(v, v.quote);
    // A sample size, a second arm or a bound in the same sentence cannot verify a point estimate.
    const quote = norm(v.quote), matches = [...quote.matchAll(/-?\d+(?:[.,]\d+)?/g)];
    const qualified = /[<>≤≥~≈]|\b(?:less than|more than|greater than|at (?:least|most)|up to|below|above|under|over|approximately|about)\b/.test(quote);
    const hasLabels = containsScreeningQuote(quote, norm(v.measure)) && (!v.arm || containsScreeningQuote(quote, norm(v.arm)));
    if (v.found && !qualified && hasLabels && matches.length === 1) {
      const hit = matches[0], tail = quote.slice(hit.index + hit[0].length).trimStart();
      const unit = explicitUnit(tail), before = quote.slice(0, hit.index);
      const afterLabel = before.slice(before.lastIndexOf(norm(v.measure)) + norm(v.measure).length).trim();
      const direct = before.includes(norm(v.measure)) && /^(?:(?:was|is|of|at|mean|median|averaged|equal|equalled|equaled|measured)\b|[\s:=(),])*$/u.test(afterLabel);
      if (direct && !/^[\/‰²³^×]/u.test(tail.slice(unit.length).trimStart())) v.quotedValue = `${hit[0]} ${unit}`.trim();
    }
    v.numberFound = v.quotedValue != null && printedNumber(v.quotedValue) === printedNumber(v.value);
  }
  if (ocr) review.quotesOcr = ocr; else delete review.quotesOcr;
  return missing;
}

const litValue = (facts, lit) => {
  const neg = lit.startsWith('!'), a = facts?.[lit.slice(neg ? 1 : 0)]?.answer || 'unclear';
  return a === 'unclear' ? 'unclear' : (a === 'yes') !== neg ? 'yes' : 'no';
};
const and = vs => (vs.includes('no') ? 'no' : vs.every(v => v === 'yes') ? 'yes' : 'unclear');
const or = vs => (vs.includes('yes') ? 'yes' : vs.length && vs.every(v => v === 'no') ? 'no' : 'unclear');

/**
 * One rule applied to one study's facts: { verdict: include | exclude | unsure, why } (why: the general literals that fail or are
 * unclear, else the route that includes, else that no route holds).
 */
export function applyRule(facts, rule) {
  const gen = rule.general.map(l => [l, litValue(facts, l)]), g = and(gen.map(x => x[1]));
  const routes = rule.any.map(grp => [grp, and(grp.map(l => litValue(facts, l)))]), r = or(routes.map(x => x[1]));
  const v = and([g, r]);
  const shown = grp => grp.join(' + ');
  let why;
  if (g === 'no') why = `fails ${gen.filter(x => x[1] === 'no').map(x => x[0]).join(', ')}`;
  else if (v === 'yes') why = `route ${shown(routes.find(x => x[1] === 'yes')[0])}`;
  else if (r === 'no') why = 'no inclusion route holds';
  else if (g === 'unclear') why = `unclear: ${gen.filter(x => x[1] === 'unclear').map(x => x[0]).join(', ')}`;
  else why = `route unclear: ${routes.filter(x => x[1] === 'unclear').map(x => shown(x[0])).join('; ')}`;
  return { verdict: VERDICT[v], why };
}

const explicitUnit = text => text.match(/^(?:mmhg|mm|cm|m|kg|mg|g|years?|months?|weeks?|days?|degrees?|points?)\b|^[°%]/i)?.[0]?.toLowerCase() || '';
const MEASURE_NORM = m => String(m || '').normalize('NFKC').toLowerCase().replace(/[‐-―−]/g, '-').replace(/\s+/g, ' ').trim();
/** The number a printed value starts with ("45.2 ± 10.1" 45.2, "−12,5" -12.5), in the criterion's unit (cm read as mm for "mm"); NaN when none. */
export function printedNumber(text, unit = '') {
  const value = String(text || '').trim().replace(/−/g, '-');
  // A range or a censored value does not establish a single measured estimate.
  if (/^[<>≤≥~≈]|\d\s*[-–—]\s*[-−]?\d|\d\s+to\s+[-\d]/i.test(value)) return NaN;
  const m = value.match(/^-?\d+(?:[.,]\d+)?/);
  if (!m || /^[eE][+-]?\d|^[.,]\d/.test(value.slice(m[0].length))) return NaN;
  const n = Number(m[0].replace(',', '.'));
  const length = { mm: 1, cm: 10, m: 1000 };
  const expected = unit.trim().toLowerCase(), explicit = explicitUnit(value.slice(m[0].length).trim());
  if (!expected || !explicit || explicit === expected) return n;
  if (length[explicit] && length[expected]) return n * length[explicit] / length[expected];
  const canonical = u => u.replace(/^degrees?$/, '°').replace(/^(year|month|week|day)s$/, '$1');
  return canonical(expected) === canonical(explicit) ? n : NaN;
}
const meets = (n, c) => (c.op === '>=' ? n >= c.value : c.op === '>' ? n > c.value : c.op === '<=' ? n <= c.value : n < c.value);
const matchesMeasure = (criterion, name) => criterion.measure.split('|').some(alias => containsScreeningQuote(name, MEASURE_NORM(alias)));

/**
 * The thresholds checked against one review's listed values: { [fact]: { answer: yes | no | unclear, values: [{ measure, value, arm, level,
 * criterion, meets }] } }. Arm-level values are read first; the cohort's only when no arm value matches a criterion.
 */
export function thresholdFacts(review, rules) {
  const R = rulesOf(rules), out = {};
  for (const t of R.thresholds || []) {
    const matched = level => (review?.values || []).filter(v => v.level === level).flatMap(v => {
      const measure = MEASURE_NORM(v.measure);
      return t.any.filter(c => matchesMeasure(c, measure)).map(c => ({ v, c }));
    });
    const arms = matched('arm'), use = arms.length ? arms : matched('cohort');
    const covered = new Set(), observed = new Set();
    const values = use.map(({ v, c }) => {
      const n = printedNumber(v.value, c.unit);
      const unit = c.unit || explicitUnit(String(v.value).trim().replace(/^[−-]?\d+(?:[.,]\d+)?\s*/, ''));
      const source = v.quotedValue || '';
      const hasUnit = !unit || !!explicitUnit(source.replace(/^[−-]?\d+(?:[.,]\d+)?\s*/, ''));
      const verified = verifiedLocation(v) && hasUnit && Number.isFinite(n) && printedNumber(source, unit) === n;
      const met = Number.isFinite(n) ? meets(n, c) : null;
      covered.add(c); observed.add(met);
      return { measure: v.measure, value: v.value, arm: v.arm, level: v.level, verified,
        criterion: `${c.measure.split('|')[0]} ${c.op} ${c.value}${c.unit ? ` ${c.unit}` : ''}`, meets: met };
    });
    const missing = [...new Set(t.any.filter(c => !covered.has(c)).map(c => c.measure.split('|')[0]))];
    const answer = observed.has(true) ? 'yes' : observed.has(false) && !missing.length && !observed.has(null) ? 'no' : 'unclear';
    out[t.fact] = { answer, missing, values, decides: t.decides };
  }
  return out;
}

/** The facts a rule is applied to: the reviewer's, with each deciding threshold's answer in place of theirs where it is not unclear. */
export function factsWithThresholds(review, rules, thresholds = thresholdFacts(review, rules)) {
  const facts = { ...(review?.facts || {}) };
  for (const [id, t] of Object.entries(thresholds)) if (t.decides && t.answer !== 'unclear') facts[id] = { ...(facts[id] || {}), answer: t.answer, why: `values: ${t.values.filter(v => v.meets != null).map(v => `${v.measure} ${v.value}`).join(', ')}`, byThreshold: true };
  return facts;
}

/** Where a threshold and the reviewer's own answer differ: [{ fact, said, values: answer, shown: the values read }]. */
export function thresholdDisagreements(review, rules) {
  return Object.entries(thresholdFacts(review, rules)).filter(([id, t]) => t.answer !== 'unclear' && (review?.facts?.[id]?.answer || 'unclear') !== t.answer)
    .map(([id, t]) => ({ fact: id, said: review?.facts?.[id]?.answer || 'unclear', values: t.answer, shown: t.values.map(v => `${v.measure} ${v.value}${v.meets == null ? '' : v.meets ? ' (meets)' : ' (does not)'}`).join('; ') }));
}

/** Every rule for one review: { [rule id]: { verdict, why } }. */
export const applyRules = (facts, rules) => Object.fromEntries((rulesOf(rules)).rules.map(r => [r.id, applyRule(facts, r)]));

/**
 * Several reviewers of one study side by side: { rules: { id: { by: { who: verdict }, agreed: verdict | '' } }, facts: { id: { by, agreed } } }
 * (agreed is empty when they differ; a fact one reviewer did not answer counts as unclear).
 */
export function compareEligibility(reviews, rules, source = null) {
  const sourceWarnings = source ? phaseReviewReasons(source) : [];
  const R = rulesOf(rules), who = Object.keys(reviews || {});
  const same = by => { const v = Object.values(by); return v.length && v.every(x => x === v[0]) ? v[0] : ''; };
  const out = { rules: {}, facts: {} }, revisionNow = factRevision(R);
  const inputs = who.map(w => {
    const review = reviews[w], thresholds = thresholdFacts(review, R), facts = factsWithThresholds(review, R, thresholds);
    const verified = {};
    for (const [id, f] of Object.entries(facts)) {
      const quotes = f.quotes || [], t = thresholds[id];
      // Older compact attachments can omit a second reviewer's evidence. Agreement alone cannot authenticate it.
      const cited = f.supported ?? (quotes.length > 0 && quotes.every(verifiedQuote));
      if (f.byThreshold) {
        const vals = t?.values || [];
        const supported = t?.answer === 'yes' ? vals.some(v => v.meets && v.verified) : vals.length && vals.every(v => v.meets === false && v.verified);
        if (supported) verified[id] = f;
      } else if (cited && !t?.decides) verified[id] = f;
    }
    return { w, facts, verified, thresholds, review };
  });
  for (const r of R.rules) {
    const verdicts = inputs.map(x => [x.w, applyRule(x.facts, r)]);
    const by = Object.fromEntries(verdicts.map(([w, v]) => [w, v.verdict])), agreed = same(by);
    const why = Object.fromEntries(verdicts.map(([w, v]) => [w, v.why]));
    const factIds = new Set([...r.general, ...r.any.flat()].map(id => id.replace(/^!/, '')));
    const reasons = [];
    if (!who.length) reasons.push('No reviewer assessment is available.');
    else if (!agreed) reasons.push('The reviewers disagree on this rule.');
    else if (agreed === 'unsure') reasons.push('The available facts do not settle this rule.');
    const designFacts = R.facts.filter(f => factIds.has(f.id) && designCriterion(f)).map(f => f.id);
    const phaseWarnings = agreed === 'exclude' && designFacts.length ? inputs.flatMap(({ review, facts }) => {
      const warnings = [...sourceWarnings, ...(review.designReview || [])];
      if (!warnings.length) return [];
      const independent = { ...facts };
      for (const id of designFacts) delete independent[id];
      return applyRule(independent, r).verdict === 'exclude' ? [] : warnings;
    }) : [];
    reasons.push(...phaseWarnings);
    const stale = inputs.some(({ review }) => {
      const revision = review.factRevision || /^v\d+-([a-f0-9]+)-/.exec(review.fingerprint || '')?.[1];
      return revision && revision !== revisionNow;
    });
    if (stale) reasons.push('The eligibility facts have changed since this assessment.');
    for (const { w, facts, verified, thresholds, review } of inputs) {
      if (agreed && agreed !== 'unsure' && applyRule(verified, r).verdict !== agreed) {
        const gaps = [...factIds].filter(id => facts[id]?.answer && facts[id].answer !== 'unclear' && !verified[id]);
        const names = R.facts.filter(f => gaps.includes(f.id)).map(f => f.text || f.id);
        reasons.push(w + ' needs verified source text for ' + (names.slice(0, 3).join(', ') || 'the deciding criteria') + '.');
        for (const id of gaps) {
          const t = thresholds[id];
          if (t?.decides && t.answer === 'unclear' && t.missing.length) reasons.push('Missing cutoff measurements: ' + t.missing.join(', ') + '.');
        }
      }
      for (const id of factIds) {
        const t = thresholds[id], answer = review.facts?.[id]?.answer;
        if (t && answer && answer !== 'unclear' && t.answer !== 'unclear' && t.answer !== answer) reasons.push('Reported values conflict with the assessment of ' + id + '.');
      }
    }
    const level = !agreed || agreed === 'unsure' || stale || phaseWarnings.length || R.problems.length ? 'unclear' : (reasons.length ? 'maybe-' : 'definitely-') + agreed;
    out.rules[r.id] = { by, agreed, why, recommendation: recommendationFor(level, [...reasons, ...R.problems]) };
  }
  for (const f of R.facts) { const by = Object.fromEntries(who.map(w => [w, reviews[w].facts?.[f.id]?.answer || 'unclear'])); out.facts[f.id] = { by, agreed: same(by) }; }
  return out;
}

/** FNV-1a, 32 bits, hex. */
function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
export const factRevision = rules => fnv(JSON.stringify(rulesOf(rules).facts));
/** What a review was made from (prompt version, facts, text, model): a recheck sends a study again only when this changed. Rules are not in it: they are re-applied by code. */
export function eligibilityFingerprint({ rules, text, model = '', max = 90000 }) {
  const R = rulesOf(rules), t = textForEligibility(text, max);
  return `v${R.facts.some(designCriterion) ? ELIG_PROMPT_V : 1}-${factRevision(R)}-${fnv(t)}-${fnv(String(model))}${R.thresholds.length ? '-' + fnv(JSON.stringify(R.thresholds.map(x => x.any.map(c => c.measure)))) : ''}`;
}

// ---- attached to the records (28 Oct 2026: the results file could not be reviewed study by study in the app) ------------------------------
// `lykos-eligibility attach` writes the reviews into the project (s.eligibilityReview: { at, studies: { [paper id]: { study, source,
// reviews } } }) by a change file; Screening's inspector draws them for the record on screen with the project's rules (s.eligibilityRules).

const VERDICT_WORD = { include: 'include', exclude: 'exclude', unsure: 'uncertain' };
/** The reviews of a results file keyed by record: { value, unmatched } (a study matches a record by its label, case and accents aside).
 * Several records sharing a label (a study and its companion reports, a conference abstract): the review goes to the study's own record, the
 * one included at full text (`fulltext`: s.fulltext), else the one that is not a report of another, else the first (17 Nov 2026: the last one
 * won, and 11 of Sham's 125 reviews sat on a companion or an abstract excluded under E6, which Screening then listed as decided against
 * every rule). */
export function attachable(results, papers, at = new Date().toISOString(), fulltext = {}) {
  const key = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const rank = p => (fulltext?.[p.id]?.decision === 'include' ? 0 : p.reportOf ? 2 : 1);
  const byLabel = new Map();
  for (const p of papers || []) { if (!p.label) continue; const k = key(p.label), was = byLabel.get(k); if (!was || rank(p) < rank(was)) byLabel.set(k, p); }
  const studies = {}, unmatched = [];
  for (const [study, r] of Object.entries(results?.studies || {})) {
    const p = byLabel.get(key(study));
    if (!p) { unmatched.push(study); continue; }
    // kept small in the project file: a reason of 160 characters, two quotes of 200 each, the values without their quotes (the results file
    // keeps the whole review)
    const cut = (t, n = 300) => (String(t || '').length > n ? `${String(t).slice(0, n - 1)}…` : String(t || ''));
    const location = q => ({ ...(q.page != null ? { page: q.page } : {}), ...(q.reportedPage != null ? { reportedPage: q.reportedPage } : {}), ...(q.ambiguousPage ? { ambiguousPage: true } : {}) });
    const facts = rv => Object.fromEntries(Object.entries(rv.facts || {}).map(([id, f]) => [id, { answer: f.answer, why: cut(f.why, 160), ...((f.quotes || []).slice(2).some(q => !verifiedQuote(q)) ? { supported: false } : {}), quotes: (f.quotes || []).slice(0, 2).map(q => ({ text: cut(q.text, 200), ...location(q), ...(q.found != null ? { found: q.found } : {}), ...(q.ocr ? { ocr: true } : {}) })) }]));
    const values = rv => (rv.values || []).map(v => ({ measure: v.measure, value: v.value, arm: v.arm, level: v.level, ...location(v), ...(v.found != null ? { found: v.found } : {}), ...(v.numberFound ? { numberFound: true } : {}), ...(v.quotedValue ? { quotedValue: v.quotedValue } : {}), ...(v.ocr ? { ocr: true } : {}) }));
    const reviews = Object.fromEntries(Object.entries(r.reviews || {}).map(([w, rv]) => [w, { by: rv.by || w, model: rv.model || '', at: rv.at || '', ...(rv.factRevision || rv.fingerprint ? { factRevision: rv.factRevision || /^v\d+-([a-f0-9]+)-/.exec(rv.fingerprint)?.[1] } : {}), ...(rv.designReview?.length ? { designReview: rv.designReview } : {}), facts: facts(rv), values: values(rv), quotesMissing: rv.quotesMissing ?? null, ...(rv.quotesOcr ? { quotesOcr: rv.quotesOcr } : {}) }]));
    // a reason and quotes once per answer to a fact: the first reviewer who gave that answer keeps them, the others the answer alone (four
    // reviewers of 52 studies kept in full were a megabyte; the agreeing evidence repeats)
    const seen = new Set();
    for (const [w, rv] of Object.entries(reviews)) for (const [id, f] of Object.entries(rv.facts)) {
      const k = `${id}\u0000${f.answer}`;
      if (seen.has(k)) {
        const source = r.reviews[w]?.facts?.[id];
        const supported = source?.quotes?.length && source.quotes.every(verifiedQuote);
        rv.facts[id] = { answer: f.answer, ...(supported ? { supported: true } : {}) };
      } else seen.add(k);
    }
    studies[p.id] = { study, source: r.source || '', reviews };
  }
  return { value: { at, studies }, unmatched };
}

/**
 * What the inspector shows for one record, or null: { study, source, reviewers, rules: [{ id, name, text, by: { who: verdict }, agreed,
 * why }], facts: [{ id, text, by: { who: { answer, why, quotes } }, agreed, threshold }], problems } (verdicts as Screening words: include,
 * exclude, uncertain; agreed is '' when the reviewers differ).
 */
export function recordEligibility(s, paperId) {
  const st = s?.eligibilityReview?.studies?.[paperId];
  if (!st || !s.eligibilityRules) return null;
  const R = readRules(s.eligibilityRules), reviewers = Object.keys(st.reviews || {});
  const same = vs => (vs.length && vs.every(v => v === vs[0]) ? vs[0] : '');
  const thresholds = Object.fromEntries(reviewers.map(w => [w, thresholdFacts(st.reviews[w], R)]));
  const comparison = compareEligibility(st.reviews, R, s.papers?.find(p => p.id === paperId));
  const rules = R.rules.map(r => {
    const assessed = comparison.rules[r.id];
    const by = Object.fromEntries(reviewers.map(w => [w, VERDICT_WORD[assessed.by[w]]]));
    return { id: r.id, name: r.name, text: r.text, by, agreed: same(Object.values(by)), recommendation: assessed.recommendation, why: assessed.why };
  });
  const facts = R.facts.map(f => {
    const by = Object.fromEntries(reviewers.map(w => [w, st.reviews[w].facts?.[f.id] || { answer: 'unclear', why: '', quotes: [] }]));
    const t = reviewers.map(w => thresholds[w][f.id]).find(Boolean) || null;
    return { id: f.id, text: f.text, by, agreed: same(Object.values(by).map(x => x.answer)), threshold: t && { answer: t.answer, decides: t.decides, values: t.values } };
  });
  const quotesOcr = reviewers.reduce((n, w) => n + (st.reviews[w].quotesOcr || 0), 0);   // quotes from pages read by text recognition, counted apart
  return { study: st.study, source: st.source, reviewers, rules, facts, problems: R.problems, quotesOcr };
}

// Candidate rule sets sometimes answer different research questions. Keep that choice visible at the record level.
export function eligibilityRecommendation(s, record) {
  const study = s?.eligibilityReview?.studies?.[record?.id || record];
  if (!study || !s.eligibilityRules) return null;
  const source = typeof record === 'string' ? s.papers?.find(p => p.id === record) : record;
  const rules = Object.values(compareEligibility(study.reviews, s.eligibilityRules, source).rules);
  if (!rules.length) return null;
  const recs = rules.map(r => r.recommendation);
  const directions = new Set(recs.map(r => r.level.split('-').at(-1)));
  if (directions.size > 1) return recommendationFor('unclear', ['Choose the applicable eligibility rule.', ...recs.flatMap(r => r.reasons)]);
  const level = (recs.find(r => r.needsReview) || recs[0]).level;
  return recommendationFor(level, recs.flatMap(r => r.reasons));
}
