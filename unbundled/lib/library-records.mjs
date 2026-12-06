import { retrievalRecord } from './project-trim.mjs';
export function pdfRank(p) {
  if (p.pdf) return 3;
  const r = p.pdfRetrieval;
  if (r?.status === 'preview' && !/full text/i.test(r.provider || '') && !/fullTextXML/.test(r.url || '')) return 2;
  return r?.status === 'unavailable' ? 0 : 1;
}
// One collator for every comparison: localeCompare with options built one per comparison, about 400,000 at 26,000 records
const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export function sortRecords(papers, key, direction = 1) {
  if (!key) return papers;
  const value = p => key === 'authors' ? (p.authors || []).join('; ') : key === 'source' ? p.journal || p.source || '' : key === 'pdf' ? pdfRank(p) : key === 'year' ? Number(p.year) || 0 : p.title || '';
  const missing = v => v === '' || (key === 'year' && v === 0);
  // each record's value worked out once, not twice per comparison; the order of equal values is the list's own (a stable sort)
  return papers.map(p => [value(p), p]).sort(([x], [y]) => {
    if (missing(x) !== missing(y)) return missing(x) ? 1 : -1;
    return direction * (typeof x === 'number' ? x - y : COLLATOR.compare(String(x), String(y)));
  }).map(([, p]) => p);
}
export const pdfFilename = paper => `${[paper.label, paper.title].filter(Boolean).join(' — ').replace(/[<>:"/\\|?*\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,100) || 'Paper'}.pdf`;

// A register as a record's database, journal or source names it, and a register's link (CENTRAL's copy keeps it as JA; its url is the
// Cochrane Library's, so not read); here, as this
// module is in the shell's static graph (lib/ref-import-extra.mjs reads the names too)
export const REGISTER_NAME = /^(ClinicalTrials\.gov|ISRCTN|ICTRP|WHO ICTRP|ANZCTR|ChiCTR|EU Clinical Trials Register|EU CTR|CTIS|DRKS|CTRI|jRCT|UMIN-CTR|IRCT|Netherlands Trial Register|PACTR|CRIS|ReBEC)\b/i;
const REGISTER_LINK = /clinicaltrials\.gov\/(study|show|ct2\/show)\/NCT|TrialID=|isrctn\.com\/ISRCTN|eudract_number:/i;
/** A register's entry, not a report (17 Nov 2026: the Sham review's included ClinicalTrials.gov entries read as PDFs "Not checked"). */
export function isRegistryRecord(p = {}) {
  if (p.type === 'trial-registration') return true;
  if (String(p.doi || '').trim() || /^\d+$/.test(String(p.pmid || '').trim())) return false;
  return /^nct-/i.test(p.key || p.id || '') || [p.database, p.journal, p.source].some(v => REGISTER_NAME.test(String(v || '').trim()))
    || [p.journalAbbr, p.journal].some(v => typeof v === 'string' && v.startsWith('http') && REGISTER_LINK.test(v));
}
/** attached, available (fetchable), registry (no PDF to look for, whatever a lookup said), unresolved (the lookup failed) or unchecked. */
export function pdfState(p) {
  const rank = pdfRank(p);
  return rank === 3 ? 'attached' : rank === 2 ? 'available' : isRegistryRecord(p) ? 'registry' : rank === 0 ? 'unresolved' : 'unchecked';
}
/** The Library switch's part: 'available' holds attached too. */
export const pdfPart = p => { const s = pdfState(p); return s === 'attached' ? 'available' : s; };
/** Counts are derived from current records, never a fixed audit total. */
export function availabilityCounts(papers) {
  return papers.reduce((counts, p) => { counts[pdfPart(p)]++; return counts; }, { available: 0, unresolved: 0, registry: 0, unchecked: 0 });
}

/** Merge only audit observations for unchanged records; never resurrect records. */
export function applyAvailabilityAudit(state, audit) {
  const byId = new Map([...state.papers].reverse().map(p => [p.id, p]));
  for (const row of audit?.papers || []) {
    const paper = byId.get(row.id);
    if (!paper || ['doi','title','url','pmid','year'].some(k => String(paper[k] || '') !== String(row.identity?.[k] || ''))) continue;
    const checked = Date.parse(row.checkedAt);
    if (!Number.isFinite(checked) || Date.parse(paper.pdfRetrieval?.at || '') >= checked) continue;
    if (row.reachable && /^https?:\/\//.test(row.url || '') && !/fullTextXML/.test(row.url)) {
      paper.pdfRetrieval = retrievalRecord({ status: 'preview', provider: row.provider || 'Verified source', url: row.url, at: row.checkedAt, doi: paper.doi || '' });
    } else if (!row.reachable && !paper.pdf) {
      paper.pdfRetrieval = retrievalRecord({ ...(paper.pdfRetrieval || {}), status: 'unavailable', at: row.checkedAt, error: row.error || 'Last check did not return a readable PDF', browserSources: row.browserSources || [] });
    }
  }
  return state;
}
