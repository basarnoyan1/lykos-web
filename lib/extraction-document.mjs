import { store$get as get, store$projectGeneration as projectGeneration } from "../boot.mjs";
import { reportedQuoteIndex } from './quotes.mjs';
import { index, locateIn, normaliseText } from './doctext.mjs';
import { textLayerQuality } from './pdf-text-quality.mjs';
import { articlePassages, hasSavedArticle, savedArticle } from './article-source.mjs';
import { headingZone } from './proof/text-index.mjs';
import { hasAdditionalSources } from './value-check.mjs';

const mappedPages = new WeakMap();
export function pdfExtractionPages(pages) {
  if (mappedPages.has(pages)) return mappedPages.get(pages);
  let lastHeading = '';
  const mapped = pages.map((page, i) => {
    const quality = page.textQuality || textLayerQuality(page.items || [], {view: page.view});
    const headings = (page.items || []).map(item => item.str.trim()).filter(line =>
      line.length <= 100 && (headingZone(line) || /^case (?:presentation|report|description|\d+)\.?$/i.test(line)));
    const section = [...new Set(headings)].join(' / ') || lastHeading;
    if (headings.length) lastHeading = headings.at(-1);
    const needsOcr = !page.ocr && quality.needsOcr;
    return { ...page, text: needsOcr ? '' : page.text, page: i + 1, section, needsOcr, reviewRequired: Boolean(page.ocr || needsOcr) };
  });
  mappedPages.set(pages, mapped);
  return mapped;
}

/** Use a kept folder transcript only for the exact PDF and physical pages it was made from. */
export async function folderOcrPages(folder, pdfRel, hash, pages) {
  if (!folder || !pdfRel || !/^[0-9a-f]{64}$/.test(hash)) return pages;
  const decode = bytes => new TextDecoder().decode(bytes);
  const { readSide } = await import('./side-gz.mjs');
  const index = await readSide(folder, '.lykos/fulltext/index.json');
  if (!index) return pages;
  const entries = JSON.parse(decode(index.bytes)).texts || {};
  const matched = Object.entries(entries).find(([stem, e]) =>
    stem && !/[\/\\:\u0000]/.test(stem) && stem !== '.' && stem !== '..' && e?.pdf === pdfRel &&
    e.pdfSha256 === hash && (!e.pageCount || e.pageCount === pages.length));
  if (!matched) return pages;
  const [stem, e] = matched;
  const recognized = new Set(e.ocrPages), unavailable = new Set([...(e.ocrReviewPages || []), ...(e.ocrPendingPages || [])]);
  if (!recognized.size && !unavailable.size) return pages;
  const file = recognized.size && await readSide(folder, `.lykos/fulltext/${stem}.txt`);
  const transcript = file ? decode(file.bytes).split('\f') : [];
  if (transcript.at(-1) === '') transcript.pop();
  return pages.map(p => {
    if (p.ocr) return p; // Positioned OCR from the reader can highlight its own words.
    const text = transcript.length === pages.length ? transcript[p.page - 1] : '';
    if (recognized.has(p.page) && text.trim())
      return { ...p, text, items: [], ocr: true, ocrTextOnly: true, needsOcr: false, reviewRequired: true };
    if (unavailable.has(p.page) || recognized.has(p.page)) return { ...p, text: '', needsOcr: true, reviewRequired: true };
    return p;
  });
}

export async function extractionIndex(paperId, { signal, preferWebsite = false, allowWebsite = true } = {}) {
  const generation = projectGeneration(), paper = get().papers.find(p => p.id === paperId);
  const pdfVersion = paper?.pdfHash, webVersion = paper?.articleSource?.hash;
  const check = () => {
    signal?.throwIfAborted();
    const current = get().papers.find(p => p.id === paperId);
    if (generation !== projectGeneration() || !current || current.pdfHash !== pdfVersion || current.articleSource?.hash !== webVersion)
      throw new Error('The source changed during extraction.');
  };
  check();
  const web = allowWebsite && hasSavedArticle(paper);
  let pdf, readError, websiteRead;
  const websiteIndex = () => websiteRead ||= (async () => {
    const article = await savedArticle(paperId);
    check();
    if (!article) return null;
    const pages = articlePassages(article).map((p, i) => ({ ...p, page: i + 1, source: 'website', sourceUrl: article.url }));
    return pages.some(p => p.text.trim())
      ? { hash: article.snapshotSha256 || article.sourceSha256, pages, source: 'website', complete: false } : null;
  })();
  if (web && preferWebsite && pdfVersion && paper.articleSource.pdfHash === pdfVersion) {
    try {
      const match = await websiteIndex();
      if (match) return match;
    } catch (error) { readError = error; check(); }
  }
  if (paper?.pdf || paper?.pdfRel || !web) {
    try { pdf = await index(paperId, {fresh: true, signal}); }
    catch (error) { readError = error; }
    check();
  }
  if (pdf) {
    let pages = pdfExtractionPages(pdf.pages);
    if (paper?.pdfRel) {
      const { activeFolder } = await import('./projects.mjs');
      try { pages = await folderOcrPages(activeFolder(), paper.pdfRel, pdf.sha256, pages); }
      catch { /* Unavailable sidecar. Use the current PDF and its own readability checks. */ }
      check();
    }
    const readable = pages.length > 0 && pages.every(p => !p.reviewRequired && p.text.trim());
    const otherSources = hasAdditionalSources(get(), paperId);
    pdf = { ...pdf, pages, source: 'pdf', complete: readable && !otherSources };
    const bound = paper?.articleSource?.pdfHash;
    // An explicitly saved alternate format can guide a structured read while the PDF
    // it was associated with is current. Replacing the PDF invalidates that association.
    if (!web || (bound && !bound.startsWith(pdf.hash)) || (readable && !(preferWebsite && bound))) return pdf;
  }
  if (web) {
    try { const match = await websiteIndex(); if (match) return match; }
    catch (error) { readError = error; check(); }
  }
  if (pdf) return pdf;
  throw readError || new Error('No readable document for this record.');
}

export function locateExtraction(idx, quote, requestedPage) {
  const n = requestedPage == null ? null : Number(requestedPage);
  if (n != null && (!Number.isSafeInteger(n) || n <= 0 || !idx.pages[n-1])) return null;
  if (idx.source === 'website') {
    const needle = normaliseText(quote).toLowerCase();
    if (needle.length < 2) return null;
    const hits = idx.pages.filter(p => (!n || p.page === n) && reportedQuoteIndex(normaliseText(p.text).toLowerCase(), needle) >= 0);
    if (hits.length !== 1) return null;
    const [p] = hits;
    return { kind: 'website', locator: p.locator, section: p.section, url: p.sourceUrl, document_version: idx.hash,
      ...(p.reviewRequired ? {reviewRequired: true} : {}) };
  }
  const hit = locateIn(n ? [idx.pages[n-1]] : idx.pages, quote, {reported:true});
  if (!hit) return null;
  const page = n || hit.page, source = idx.pages[page-1];
  return { page, rects: hit.rects, document_version: idx.hash, ...(source.section ? {section: source.section} : {}),
    ...(hit.ocr ? {ocr: true, reviewRequired: true} : {}) };
}

export function extractionMarker(p) {
  if (p.source === 'website') return `[[section ${p.page} | ${p.locator}]] ${p.section || ''}`;
  return `[[page ${p.page}]]` + (p.needsOcr ? ' [needs OCR]' : p.ocr ? ' [OCR, verify against image]' : '');
}
