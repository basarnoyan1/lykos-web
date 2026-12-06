// Select whole source units so a table keeps its headings and footnotes. Only location
// hints cross between papers. Another study's value or quote is never a search term.
import { hasSavedArticle } from './article-source.mjs';
import { lib_cells$proofOf as proofOf, lib_cells$loadProofs as loadProofs, lib_cells$hasCell as hasCell } from "../boot.mjs";

const folded = text => String(text || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const stop = new Set('the and for with from between versus value values reported recorded what which field study paper article original number primary secondary adjusted mean lower upper confidence interval group groups outcome outcomes result results units'.split(' '));
const terms = text => [...new Set(folded(text).split(' ').filter(w => w.length >= 3 && !stop.has(w)))];
const fieldText = c => [c.label, c.guidance, c.description].filter(Boolean).join(' ');
const articleJournal = p => folded(p.journal || (hasSavedArticle(p) && p.articleSource.journal));
const articleType = p => {
  const text = folded([p.design, p.studyDesign, p.publicationType, hasSavedArticle(p) && p.articleSource.articleType, p.title].filter(Boolean).join(' '));
  if (/\b(randomi[sz]ed|randomi[sz]ation|clinical trial)\b/.test(text)) return 'trial';
  if (/\bcase (report|series|presentation)\b/.test(text)) return 'case';
  if (/\b(cohort|case control|cross sectional)\b/.test(text)) return 'observational';
  return '';
};
const locations = [
  [/\b(eligib|inclus|exclus|recruit|allocation|randomi[sz]ation|conceal|masking|blinding|setting|design)/, /method|participant|recruit|eligib|design|protocol/],
  [/\b(age|baseline|characteristic|female|male|demographic|enroll|enrol|recruit)/, /baseline|characteristic|participant|patient|flow/],
  [/\b(outcome|effect|difference|estimate|mortality|safety|adverse|follow up|blood pressure|score|interval|response)/, /result|finding|outcome|effect|safety/]
];

/** Where a study's saved values were read, and where reports like it put each column; loads the proofs of the studies it reads. */
export async function savedReadingHints(state, paper, columns) {
  const evidence = [], headings = new Map();
  const journal = articleJournal(paper), type = articleType(paper);
  const proof = (study, c) => { const r = { study, column: c.id }; return hasCell(state, r) ? proofOf(state, r) : undefined; };
  await loadProofs(state, paper.id);
  for (const c of columns) {
    for (const item of proof(paper.id, c)?.evidence || []) evidence.push({ ...item, field: c.id });
    // a proposal is not a cell: its quote sits beside its locator
    const p = state.proposals?.[paper.id + ':' + c.id];
    for (const item of p?.evidence || []) evidence.push({ ...item, field: c.id });
    if (p?.source_locator && p.quote) evidence.push({ ...p.source_locator, quote: p.quote, field: c.id });
  }
  if (journal && type) for (const other of state.papers || []) {
    if (other.id === paper.id || articleJournal(other) !== journal || articleType(other) !== type) continue;
    await loadProofs(state, other.id);
    for (const c of columns) for (const e of proof(other.id, c)?.evidence || []) {
      if (!e.section || !e.document_version || e.reviewRequired) continue;
      const set = headings.get(c.id) || new Set();
      // Captions and table ordinals belong to their own report.
      const heading = folded(e.section).replace(/\b(table|figure) \d+.*$/g, '').trim();
      if (heading && !/\d/.test(heading)) set.add(heading);
      headings.set(c.id, set);
    }
  }
  return { evidence, headings };
}

export function extractionPages(pages, { paper = {}, columns = [], evidence = [], headings = new Map(), hash } = {}) {
  const full = { pages, partial: false, reason: 'full source' };
  if (!columns.length || !pages.length) return full;
  const indexed = pages.map(p => {
    const title = folded(p.section || p.text.slice(0, 180));
    return { p, title, body: ' ' + folded(p.text) + ' ' };
  });
  const chosen = new Set(), type = articleType(paper);
  for (const c of columns) {
    const label = folded(fieldText(c)), words = terms(label);
    const zones = locations.filter(([field]) => field.test(label)).map(([,section]) => section);
    const saved = evidence.filter(e => hash && e.document_version === hash && e.field === c.id && e.quote);
    const known = headings.get(c.id) || [];
    const candidates = indexed.map(({ p, title, body }, i) => {
      if (!p.text.trim() || p.needsOcr) return { i, score: 0 };
      const bound = saved.some(e => (e.locator && p.source === 'website' ? e.locator === p.locator : e.page === p.page) && p.text.replace(/\s+/g, ' ').includes(e.quote.replace(/\s+/g, ' ').trim()));
      if (bound) return { i, score: 1000 };
      if (/^references?\b|^bibliography\b/.test(title)) return { i, score: 0 };
      let score = words.reduce((sum, w) => sum + (body.includes(' ' + w + ' ') ? 2 : 0) + (title.includes(w) ? 2 : 0), 0);
      if (zones.some(zone => zone.test(title))) score += 3;
      if (type === 'case' && /\bcase (report|presentation|description|\d+)\b/.test(title)) score += 2;
      if ([...known].some(h => title === h || title.startsWith(h + ' '))) score += 3;
      if (/^abstract\b|^introduction\b/.test(title) && score) score = Math.max(1, score - 3);
      return { i, score };
    }).filter(x => x.score > 0).sort((a,b) => b.score - a.score || a.i - b.i);
    if (!candidates.length) return full;
    const take = candidates.filter(x => x.score === 1000);
    for (const { i } of take.length ? take : candidates.slice(0, 3)) {
      chosen.add(i);
      if (pages[i].source !== 'website' && /\btable\s+\w+/i.test(pages[i].text)) {
        for (const k of [i-1, i+1]) if (pages[k] && /\bcontinu(?:ed|ation)\b/i.test(pages[Math.max(i,k)].text)) chosen.add(k);
      }
    }
  }
  if (chosen.size === pages.length) return full;
  return { pages: pages.filter((_,i) => chosen.has(i)), partial: true, reason: 'saved evidence and section matches' };
}
