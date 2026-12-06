// Provider lists are leads. They do not attach a file or confirm any pointer.
import { lib_limiter$limited as limited } from "../boot.mjs";
import { doiKey } from './open-access.mjs';

const EPMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
const PMC = /^PMC\d+$/i;
const DOI = /^10\.\d{4,9}\/[^\s"'<>]+$/i;
const XLINK = 'http://www.w3.org/1999/xlink';

export const canLookUpSupplements = p => Boolean(DOI.test(doiKey(p?.doi)) || /^\d+$/.test(p?.pmid) || PMC.test(p?.pmcid));

export function crossrefSupplements(message) {
  const found = new Map();
  for (const relation of message?.relation?.['is-supplemented-by'] || []) {
    const id = String(relation?.id || '').trim();
    if (!id) continue;
    const doi = doiKey(id);
    let url = DOI.test(doi) ? `https://doi.org/${doi.split('/').map(encodeURIComponent).join('/')}` : '';
    if (!url) {
      try {
        const candidate = new URL(id);
        if (['https:', 'http:'].includes(candidate.protocol)) url = candidate.href;
      } catch { /* an accession or identifier is still useful to read */ }
    }
    found.set(url || id, { label: id, url });
  }
  return [...found.values()];
}

export function europePmcSupplements(xml, pmcid) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'article') throw new Error('Full text unavailable');
  const article = `https://europepmc.org/articles/${pmcid}`, found = new Map();
  for (const element of doc.querySelectorAll('supplementary-material, inline-supplementary-material')) {
    if (element.closest('sub-article, response')) continue;
    const media = element.getAttributeNS(XLINK, 'href') || [...element.querySelectorAll('media')].map(m => m.getAttributeNS(XLINK, 'href')).find(Boolean);
    const label = element.querySelector('label')?.textContent.trim() || media || element.querySelector('caption')?.textContent.trim();
    if (!label) continue;
    const id = element.getAttribute('id');
    found.set(media || id || label, { label, url: id ? `${article}#${encodeURIComponent(id)}` : article });
  }
  return [...found.values()];
}

export async function lookUpSupplements(paper, { fetchImpl = fetch, signal = AbortSignal.timeout(15_000) } = {}) {
  const doi = doiKey(paper.doi), pmid = String(paper.pmid || '');
  const get = async (url, type) => {
    const response = await limited(url, u => fetchImpl(u, { signal }), { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response[type]();
  };
  const epmc = async () => {
    let pmcid = PMC.test(paper.pmcid) ? paper.pmcid.toUpperCase() : '';
    if (!pmcid) {
      const query = /^\d+$/.test(pmid) ? `EXT_ID:${pmid} AND SRC:MED` : `DOI:"${doi}"`;
      const params = new URLSearchParams({ query, format: 'json', pageSize: '5' });
      const { resultList } = await get(`${EPMC}/search?${params}`, 'json');
      const match = resultList?.result?.find(r => PMC.test(r.pmcid) && ((pmid && r.pmid === pmid) || (doi && doiKey(r.doi) === doi)));
      pmcid = match?.pmcid || '';
    }
    return pmcid ? europePmcSupplements(await get(`${EPMC}/${pmcid}/fullTextXML`, 'text'), pmcid) : [];
  };
  const sources = new Map();
  if (DOI.test(doi)) sources.set('Crossref', get(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, 'json').then(r => crossrefSupplements(r.message)));
  if (canLookUpSupplements(paper)) sources.set('Europe PMC', epmc());
  return Promise.all([...sources].map(async ([source, result]) => {
    try { return { source, items: await result }; }
    catch (error) { return { source, items: [], error: error.message }; }
  }));
}
