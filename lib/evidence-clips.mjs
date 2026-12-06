// What an evidence check's cards show (docs/Evidence_Checks.md, "Dialog", step 3), with no DOM: the order of the cards, a sheet range as a small
// table with two rows of context, the band of a page a quote is cropped to, a card's found status and the record card's lines. The
// renderers in views/evidence-clips.mjs draw from these; the tests read them under Node. Only locators and file hashes are stored, never a
// picture: every clipping is drawn from the source when its card is shown.
import { targetValue } from './evidence-checks.mjs';
import { lib_text$baseName as baseName } from "../boot.mjs";
import { lib_cells$cellCheck as cellCheck, lib_cells$cellAt as cellAt } from "../boot.mjs";

const str = v => (v == null ? '' : String(v));

/** A1-style range ("B4:D9", "C7", "$B$4") → { c0, r0, c1, r1 } (0-based), or null. */
export function parseRange(ref) {
  const m = /^\s*\$?([A-Z]{1,3})\$?(\d+)(?:\s*:\s*\$?([A-Z]{1,3})\$?(\d+))?\s*$/i.exec(str(ref));
  if (!m) return null;
  const col = l => [...l.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const a = { c: col(m[1]), r: Number(m[2]) - 1 }, b = m[3] ? { c: col(m[3]), r: Number(m[4]) - 1 } : a;
  if (a.r < 0 || b.r < 0) return null;
  return { c0: Math.min(a.c, b.c), r0: Math.min(a.r, b.r), c1: Math.max(a.c, b.c), r1: Math.max(a.r, b.r) };
}
/** A column's letters: 0 → A, 27 → AB. */
export function columnName(i) {
  let n = i + 1, out = '';
  while (n > 0) { const r = (n - 1) % 26; out = String.fromCharCode(65 + r) + out; n = Math.floor((n - 1) / 26); }
  return out;
}

/**
 * The window of a sheet a sheet-range card draws: the range with `context` rows above and below and one column either side, at most `maxRows`
 * rows and `maxCols` columns (a long range is cut, and says so). `rows` are the sheet's rows (lib/xlsx-read.mjs). Answers
 * { cols: [letter], rows: [{ n, cells: [{ text, marked }] }], cut } or null when the range does not parse.
 */
export function sheetWindow(sheetRows, range, { context = 2, maxRows = 14, maxCols = 8 } = {}) {
  const r = typeof range === 'string' ? parseRange(range) : range;
  if (!r) return null;
  const rows = Array.isArray(sheetRows) ? sheetRows : [];
  const r0 = Math.max(0, r.r0 - context), c0 = Math.max(0, r.c0 - 1);
  const rEnd = Math.max(r0, Math.min(r.r1 + context, Math.max(rows.length - 1, r.r1))), cEnd = r.c1 + 1;
  const r1 = Math.min(rEnd, r0 + maxRows - 1), c1 = Math.min(cEnd, c0 + maxCols - 1);
  const cols = [];
  for (let j = c0; j <= c1; j++) cols.push(columnName(j));
  const out = [];
  for (let i = r0; i <= r1; i++) {
    const cells = [];
    for (let j = c0; j <= c1; j++) cells.push({ text: str(rows[i]?.[j]).slice(0, 120), marked: i >= r.r0 && i <= r.r1 && j >= r.c0 && j <= r.c1 });
    out.push({ n: i + 1, cells });
  }
  return { cols, rows: out, cut: r1 < rEnd || c1 < cEnd };
}

/** The cards of a check in their columns: supports, contradicts, context (each piece with its index in `evidence`). */
export function cardColumns(c) {
  const out = { supports: [], contradicts: [], context: [] };
  (c?.evidence || []).forEach((p, i) => { if (p.kind !== 'record') (out[p.role] || out.context).push({ ...p, index: i }); });
  return out;
}

/**
 * A card's found status, in words: 'Found', 'Quote not found', 'Not in the sheet', 'No file', 'File changed' (the file's hash now is not the
 * one recorded on arrival) or '' (nothing to read: a text, a derivation, or a piece no one read). `hashNow` is the file's SHA-256 when it was
 * read for drawing.
 */
export function foundWords(p, hashNow = '') {
  if (p.where?.problem && p.found === false) return /no file/.test(p.where.problem) ? 'No file' : 'Not found';
  if (hashNow && p.fileHash && hashNow !== p.fileHash) return 'File changed';
  if (p.found === true) return 'Found';
  if (p.found === false) return p.kind === 'pdf-quote' ? 'Quote not found' : p.kind === 'sheet-range' ? 'Not in the sheet' : 'Not found';
  return '';
}

/** A piece's source line: the file and where in it ("Smith 2019.pdf, p. 4"; "Table S2.xlsx, Table S2!A2:C2"). */
export function sourceLine(p) {
  const file = baseName(str(p.source));
  const loc = p.locator && typeof p.locator === 'object' ? p.locator : { range: str(p.locator) };
  if (p.kind === 'sheet-range') return `${file}, ${loc.sheet ? `${loc.sheet}!` : ''}${str(loc.range).toUpperCase()}`;
  const page = p.where?.page || loc.page;
  if (p.kind === 'pdf-quote' || p.kind === 'pdf-box') return `${file}${page ? `, p. ${page}` : ''}`;
  if (p.kind === 'image') return file;
  return file || (p.kind === 'derivation' ? 'Derivation' : 'Note');
}

/**
 * The record card, always first: what the record holds now for the target, the value the check proposes when it differs, and for a value
 * its settled proof (decision, page, quote and whether the quote was found). Answers { lines: [[label, text]], page }.
 */
export function recordLines(s, c) {
  const now = targetValue(s, c.target), kind = c.target?.kind, lines = [];
  if (kind === 'study') { const vals = Object.entries(now || {}); lines.push(['Recorded', vals.length ? `${vals.length} values` : 'No values']); }
  else lines.push(['Recorded', str(now) || 'Empty']);
  if (c.proposed && str(c.proposed.value) !== str(now)) lines.push(['Proposed', c.proposed.value]);
  if (c.proposed?.reason) lines.push(['Reason', c.proposed.reason]);
  let page = null;
  if (kind === 'value') {
    const key = c.target.item.slice(6);
    // the cell the address names, held or not (cellAt with create gives its reference; an address that names no cell has no check)
    let r = null; try { r = cellAt(s, key, { create: true }); } catch { /* names no cell */ }
    const settled = (r && cellCheck(s, r)?.settled) || null;
    if (settled) { lines.push(['Proof', `${settled.decision[0].toUpperCase()}${settled.decision.slice(1)}${settled.page ? `, p. ${settled.page}` : ''}`]); page = Number(settled.page) || null; }
    if (settled?.quote) lines.push(['Quote', `“${settled.quote}”${settled.found === false ? ' (not found in the text)' : ''}`]);
  }
  return { lines, page };
}

/** A derivation's inputs: the indices of the cards it names (locator `{ inputs: [i] }`), those that exist. */
export const derivationInputs = (c, p) => (Array.isArray(p?.locator?.inputs) ? p.locator.inputs : []).map(Number).filter(i => Number.isInteger(i) && c.evidence?.[i] && c.evidence[i] !== p);

/**
 * A quote found in a page's text layer the way the reading on arrival finds it: letters and digits only, case and spacing ignored, so the
 * blank pieces a table's text layer puts between cells, a ligature or a dash do not hide it. `texts` are the spans' texts in order. Answers
 * { start: [span, offset], end: [span, offset] } (offsets into each span's own text, the end exclusive) or null.
 */
export function spanMatch(texts, quote) {
  const keep = ch => ch.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const needle = [...str(quote)].map(keep).join('');
  if (needle.length < 4) return null;
  let flat = '';
  const at = [];   // flat index -> [span, offset of the character it came from]
  (texts || []).forEach((t, i) => {
    let off = 0;
    for (const ch of str(t)) { for (const k of keep(ch)) { flat += k; at.push([i, off, ch.length]); } off += ch.length; }
  });
  const hit = flat.indexOf(needle);
  if (hit < 0) return null;
  const last = at[hit + needle.length - 1];
  return { start: at[hit].slice(0, 2), end: [last[0], last[1] + last[2]] };
}

/**
 * The height of the quote's type (a page's pixels): the median height of the text runs (`runs`, non-blank) its rectangles overlap, else the
 * median of its own rectangles. A table's blank pieces between cells select as tall slivers, so the rectangles alone overstate it.
 */
export function quoteLineHeight(boxes, runs) {
  const hits = (runs || []).filter(r => r.height > 0 && (boxes || []).some(b => r.left < b.left + b.width && b.left < r.left + r.width && r.top < b.top + b.height && b.top < r.top + r.height));
  const hs = (hits.length ? hits : (boxes || [])).map(b => b.height).filter(h => h > 0).sort((x, y) => x - y);
  return hs.length ? hs[Math.floor(hs.length / 2)] : 0;
}

/** The line height (viewport pixels at scale 1) every card's text is drawn at, so a table's small type and a body's are one size on screen. */
export const CLIP_LINE = 12;   // 16 until 5 Dec 2026: the page read larger than the dialog's own text and showed only a few lines

/**
 * The window of a page a quote's card shows, in the drawn page's pixels: `width` × `height` (the card's clip area) or less where the page or
 * the quote's own column is smaller. The quote's column is the horizontal extent of the text lines (`lines`, { left, top, width, height })
 * near the quote that overlap it, a line across most of the page (a title over two columns) left out unless the quote is that wide itself;
 * the window is centred on the quote and kept inside the column and the page. A quote wider or taller than the window shows its start.
 */
export function clipFrame(boxes, lines, { pageWidth, pageHeight, width, height, pad = 16 } = {}) {
  const q = (boxes || []).filter(b => b && b.width > 0 && b.height > 0);
  if (!q.length || !(pageWidth > 0) || !(pageHeight > 0) || !(width > 0) || !(height > 0)) return null;
  const qx0 = Math.min(...q.map(b => b.left)), qx1 = Math.max(...q.map(b => b.left + b.width));
  const qy0 = Math.min(...q.map(b => b.top)), qy1 = Math.max(...q.map(b => b.top + b.height));
  const h = Math.min(height, pageHeight);
  const top = qy1 - qy0 > h - 2 * pad ? Math.max(0, qy0 - pad) : (qy0 + qy1) / 2 - h / 2;
  const t = Math.max(0, Math.min(pageHeight - h, top));
  const wide = qx1 - qx0 > pageWidth / 2;
  let x0 = qx0, x1 = qx1;
  for (const l of lines || []) {
    if (!(l.width > 0) || l.top + l.height < t || l.top > t + h) continue;
    if (l.left + l.width <= qx0 || l.left >= qx1) continue;
    if (!wide && l.width > pageWidth * 0.6) continue;
    x0 = Math.min(x0, l.left); x1 = Math.max(x1, l.left + l.width);
  }
  x0 = Math.max(0, x0 - pad); x1 = Math.min(pageWidth, x1 + pad);
  const w = Math.min(width, x1 - x0);
  const want = qx1 - qx0 > w - 2 * pad ? qx0 - pad : (qx0 + qx1) / 2 - w / 2;   // a quote wider than the window shows its start
  const left = Math.max(x0, Math.min(x1 - w, want));
  return { left: Math.round(left), top: Math.round(t), width: Math.round(w), height: Math.round(h) };
}
