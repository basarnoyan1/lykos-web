// The study filters in the app (plan §4.15j, "Filters by what the studies are"): the facets lib/study-facets.mjs makes from the included
// studies' own values, Found in (where their records came from) and Scale (the instruments of their outcomes, and of the change synthesis'
// coded outcomes), over the project as it is now. Extraction's Add filter and an output's rows read them.
import { lib_review_studies$isIncluded as isIncluded } from "../boot.mjs";
import { studyValues } from './study-evidence-rows.mjs';
import { summaryScales } from './results-scales.mjs';
import { fieldFacets, sourceGroup, recordSources, facetFilter } from './study-facets.mjs';

let memo = { key: null, out: null };

/** { facets: [{ key, label, of: Map(studyId → Set) }], studyOf(id) → the study a record is a report of, or itself } for state `s` at `version`. */
export function appStudyFacets(s, version) {
  if (memo.key === version && memo.s === s) return memo.out;
  const papers = s.papers || [], included = papers.filter(p => isIncluded(s, p.id)), ids = new Set(included.map(p => p.id));
  const byId = new Map(papers.map(p => [p.id, p])), studyOf = id => { const p = byId.get(id); return p?.reportOf && ids.has(p.reportOf) ? p.reportOf : ids.has(id) ? id : null; };
  const studies = included.filter(p => !(p.reportOf && ids.has(p.reportOf)));
  const reports = new Map(); for (const p of included) if (p.reportOf && ids.has(p.reportOf)) (reports.get(p.reportOf) || reports.set(p.reportOf, []).get(p.reportOf)).push(p);
  const rows = new Map(studies.map(p => [p.id, studyValues(s, p).flatMap(g => g.rows)]));
  const facets = fieldFacets(studies.map(p => ({ id: p.id, rows: rows.get(p.id) })));
  const found = new Map(studies.map(p => [p.id, new Set([p, ...(reports.get(p.id) || [])].flatMap(recordSources).map(sourceGroup).filter(Boolean))]));
  // the scales: an outcome entry's instrument, and the change synthesis' (a study whose outcomes no table holds)
  // the synthesis' coded instruments when it has any (one name a scale), else what the outcome entries say
  let byStudy = {}; try { byStudy = summaryScales(s, { studyOf })?.byStudy || {}; } catch { /* no change synthesis */ }
  const coded = Object.values(byStudy).some(outs => outs.some(o => o.instrument));
  const scales = new Map(studies.map(p => [p.id, new Set(coded ? (byStudy[p.id] || []).map(o => o.instrument).filter(Boolean)
    : rows.get(p.id).filter(r => /(^|\.)out_instrument~/.test(r.field) && r.text && r.text !== 'NR').map(r => r.text))]));
  const own = (key, label, of) => ([...of.values()].some(x => x.size) ? [{ key, label, of }] : []);
  const out = { facets: [...facets, ...own('src', 'Found in', found), ...own('scale', 'Scale', scales)], studyOf };
  memo = { key: version, s, out };
  return out;
}

/** A menu of the facets (each a submenu of its levels with their counts among `ids` the other filters leave, the chosen one checked) on `chosen`. */
export function facetMenu(facets, chosen, ids, set) {
  const f = facetFilter(facets, chosen);
  return facets.map(x => { const cs = f.choices(x.key, ids); return cs.length < 2 && !chosen[x.key] ? null : { label: x.label, submenu: cs.slice(0, 30).map(c => ({ label: c.level, meta: String(c.count), checked: chosen[x.key] === c.level,
    run: () => set({ ...chosen, [x.key]: chosen[x.key] === c.level ? '' : c.level }) })) }; }).filter(Boolean);
}
