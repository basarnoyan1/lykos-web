// A study's citations within the review, for the study's Details (lib/study.mjs): the included studies it cites and those that cite it,
// read from the reference lists OpenAlex gives (lib/cross-citations.mjs keeps them on the records as `p.openalex = { id, refs, at }`),
// listed in the study's Details and on its page. Nothing is fetched here except by readReferences, which a person starts.
import { lib_review_studies$screeningStarted as screeningStarted, lib_review_studies$isIncluded as isIncluded } from "../boot.mjs";

/** The studies a citation can link to: the included ones once screening has started, else every record; never the study itself. */
export function citationPool(st, p) {
  const screened = screeningStarted(st);
  return (st.papers || []).filter(x => x.id !== p.id && (!screened || isIncluded(st, x.id)));
}

/**
 * `{ read, cites, citedBy, unread }` for a study: `read` whether its own reference list is kept; `cites` the pool's studies in it;
 * `citedBy` the pool's studies whose lists name it; `unread` the pool's studies with no list yet (their citations of it are not known).
 * Each list is ordered by year, then label.
 */
export function studyCitations(st, p) {
  const pool = citationPool(st, p), order = (a, b) => (Number(a.year) || 9999) - (Number(b.year) || 9999) || String(a.label).localeCompare(String(b.label));
  const byOa = new Map(pool.filter(x => x.openalex?.id).map(x => [x.openalex.id, x]));
  const own = p.openalex?.id;
  return {
    read: !!own,
    cites: own ? [...new Set(p.openalex.refs || [])].map(r => byOa.get(r)).filter(Boolean).sort(order) : [],
    citedBy: own ? pool.filter(x => (x.openalex?.refs || []).includes(own)).sort(order) : [],
    unread: pool.filter(x => !x.openalex?.id && (x.doi || x.pmid)),
  };
}

/** Reads the reference lists of the study and of the pool's studies that have none (OpenAlex, by DOI or PMID) and keeps them. */
export async function readReferences(st, p, { update, onProgress } = {}) {
  const [cc, ms] = await Promise.all([import('./cross-citations.mjs'), import('./model-settings.mjs')]);
  const papers = [p, ...citationPool(st, p)].filter(x => !x.openalex?.id && (x.doi || x.pmid));
  if (!papers.length) return { found: 0, missing: 0 };
  const { found, missing } = await cc.fetchReferences(papers, { settings: ms.settings(), onProgress });
  update(s => cc.saveReferences(s, found));
  return { found: found.length, missing: missing.length };
}

