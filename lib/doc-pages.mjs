// The pages of a document's parts, read from a PDF of it (Research_Coverage §10 item 7, step 6). A journal of the Lancet family cites an
// appendix by page ("appendix pp 4–7"), so the main text needs the first and last page of each appendix item as the PDF prints them. The
// document as data (lib/manuscript-data.mjs) names its parts by block; this module finds each block's page in the PDF's text lines and
// keeps the map on the document (`pages`), which a page binding ({ src: 'page', … }) reads.
//
// The rule (the Sham build's 14-appendix-pages.mjs, made general): the items are the document's headings and captions in order; each is
// found on the first line after the previous item's that begins with the item's start (its label "Appendix table 3: ",
// else its text); its last page is the page before the next item when that one begins its page, else the next item's first page; the last
// item runs to the end. A contents list ("Appendix methods 1: … (pp 4–7)") is items too, so the items after it are not found in it. Every
// other paragraph is a passage: found inside its item's pages, where a line begins with its first words, and kept only when exactly one
// line there does. Lines are compared without white space (a PDF's text runs split and space words freely) and in Unicode NFKC.
//
// Pure: page lines and blocks in, the map out. pdfPageLines (Node or browser) turns a pdf.js document into the page lines.

const LABEL = /^((?:[A-Za-z][\w-]*\s+){0,2}[A-Za-z][\w-]*\s+[A-Z]?\d+[a-z]?\s*[:.])\s/;   // "Appendix table 3: ", "eFigure 2. ", "Table 1: "
export const squash = s => String(s ?? '').normalize('NFKC').replace(/[\s​­]+/g, '');
const textOf = b => (typeof b?.text === 'string' && b.text) || (b?.runs || []).map(r => r?.t ?? '').join('');
const PASSAGE_CHARS = 48;   // a passage's start: enough of its first line to be told from the others of its item

/** The label a caption or numbered heading begins with ("Appendix methods 1:"), or ''. */
export const labelOf = text => LABEL.exec(String(text ?? '').trimStart())?.[1] ?? '';

/**
 * The parts of a document whose pages are read: `{ items, passages }`. Items are headings (h1 to h6, not the document's title) and
 * captions: a paragraph that begins with a label (contents lines among them), in document order. Passages are the other paragraphs
 * with text, each under the item before it.
 */
export function pageParts(doc) {
  const items = [], passages = [];
  for (const b of doc?.blocks || []) {
    const t = textOf(b).trim();
    if (!t) continue;
    const heading = /^h[1-6]$/.test(b.type) && b.styleId !== 'Title', label = b.type === 'p' || heading ? labelOf(t) : '';
    if (heading || label) items.push({ id: b.id, start: squash(label || t).slice(0, 2 * PASSAGE_CHARS) });
    else if (b.type === 'p' && items.length) passages.push({ id: b.id, start: squash(t).slice(0, PASSAGE_CHARS), under: items.at(-1).id });
  }
  return { items, passages };
}

/**
 * Each part's pages: `{ map: { block id: [first, last, top] }, last, missing: [ids] }`. `pageLines` is the PDF's pages, each its lines top
 * to bottom (squashed or not); `top` 1 when the part begins its page (its start is on the page's first line), else 0. An item not found
 * stops the items after it from being read against a wrong page: they are missing too.
 */
export function pageMap(pageLines, { items = [], passages = [] } = {}) {
  const lines = pageLines.map(ls => ls.map(squash).filter(Boolean)), n = lines.length, map = {}, missing = [];
  // a line that begins the start; a start longer than its line (a heading over two lines) is read on the line and the ones after it
  const runOn = lines.map(ls => ls.map((l, i) => ls.slice(i, i + 4).join('')));
  const found = [];
  let page = 0, line = -1, lost = false;   // where the item before was found: an item is read after it, not on a contents line before it
  for (const it of items) {
    if (lost || !it.start) { missing.push(it.id); continue; }
    let at = -1, i = -1;
    for (let p = page; p < n && at < 0; p++) { i = runOn[p].findIndex((l, k) => (p > page || k > line) && l.startsWith(it.start)); if (i >= 0) at = p; }
    if (at < 0) { missing.push(it.id); lost = true; continue; }
    found.push({ id: it.id, first: at + 1, top: i === 0 ? 1 : 0 });
    page = at; line = i;
  }
  found.forEach((it, i) => {
    const next = found[i + 1], last = !next ? n : next.top ? next.first - 1 : next.first;
    map[it.id] = [it.first, Math.max(it.first, last), it.top];
  });
  for (const ps of passages) {
    const sec = map[ps.under];
    if (!sec || !ps.start) { missing.push(ps.id); continue; }
    const hits = [];
    for (let p = sec[0] - 1; p < sec[1]; p++) runOn[p].forEach((l, i) => { if (l.startsWith(ps.start)) hits.push([p + 1, i]); });
    if (hits.length !== 1) { missing.push(ps.id); continue; }
    map[ps.id] = [hits[0][0], hits[0][0], hits[0][1] === 0 ? 1 : 0];
  }
  return { map, last: n, missing };
}

/**
 * The pages of a part as a page binding asks for them (`edge`): 'first' its first page, 'last' its last, 'before' the last page of what
 * precedes it (the page before when it begins its page, else its own). null when the map does not hold it.
 */
export function pageOf(pages, block, edge = 'first') {
  const p = pages?.map?.[block];
  if (!Array.isArray(p)) return null;
  return edge === 'last' ? p[1] : edge === 'before' ? Math.max(1, p[0] - (p[2] ? 1 : 0)) : p[0];
}

/**
 * A pdf.js page's text as lines, top to bottom, each its runs left to right: runs whose baselines are within half the smaller
 * font's height are one line (a superscript stays on its line). Upright text only; `items` is getTextContent().items.
 */
export function linesOfItems(items) {
  const runs = [];
  for (const it of items || []) {
    if (typeof it?.str !== 'string' || !it.str.trim() || !Array.isArray(it.transform)) continue;
    const [a, b, c, d, x, y] = it.transform;
    if (Math.abs(b) > 0.01 * Math.abs(a) + 0.01 || Math.abs(c) > 0.01 * Math.abs(d) + 0.01) continue;
    runs.push({ s: it.str, x, y, h: Math.abs(it.height || d) || 1 });
  }
  runs.sort((p, q) => q.y - p.y || p.x - q.x);
  const lines = [];
  for (const r of runs) {
    const l = lines.find(k => Math.abs(k.y - r.y) <= Math.min(k.h, r.h) / 2);
    if (l) l.runs.push(r); else lines.push({ y: r.y, h: r.h, runs: [r] });
  }
  return lines.sort((p, q) => q.y - p.y).map(l => l.runs.sort((p, q) => p.x - q.x).map(r => r.s).join(' ').replace(/\s+/g, ' ').trim());
}

/** Every page of a pdf.js document as lines (linesOfItems). */
export async function pdfPageLines(doc) {
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    out.push(linesOfItems((await page.getTextContent()).items));
    page.cleanup?.();
  }
  return out;
}
