// The clippings of an evidence check (docs/Evidence_Checks.md, "Data" and "Dialog", step 3): one card per piece, drawn live from its source.
// A card is drawn at a fixed size first (its head, a placeholder of the clip's height, its quote), so nothing moves when the clip arrives;
// the clips are drawn one at a time, and a newer draw (the next check) drops an older one. PDF.js is imported only when a PDF card is drawn,
// and the documents are let go when the dialog closes (`release`). Nothing drawn is saved: only locators and file hashes are stored.
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$CH_STEPS as CH_STEPS } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { sheetWindow, spanMatch, clipFrame, quoteLineHeight, CLIP_LINE, foundWords, sourceLine, recordLines, derivationInputs } from '../lib/evidence-clips.mjs';
import { targetValue, targetKindOf } from '../lib/evidence-checks.mjs';
import { lib_cells$addressParts as addressParts } from "../boot.mjs";

const KIND_NAME = { 'pdf-quote': 'Quote', 'pdf-box': 'Region', 'sheet-range': 'Cells', record: 'Record', text: 'Note', derivation: 'Derivation', image: 'Image' };
const DRAWN = new Set(['pdf-quote', 'pdf-box', 'sheet-range', 'image']);
const chOf = text => CH_STEPS.find(c => c >= String(text).length) ?? CH_STEPS.at(-1);
const FOUND_SLOT = chOf('Not in the sheet');   // the longest a found status says

/** A study check's values as pairs: the field in words, the value, the column id (empty values left out). Other checks hold one value. */
export function valuePairs(s, c) {
  if (targetKindOf(c.target?.item) !== 'study') return [];
  return Object.entries(targetValue(s, c.target) || {}).filter(([, v]) => v !== '')
    .map(([k, v]) => ({ label: fieldWords(k), value: v, column: addressParts(k).cell.replace(/@arm\d+$/, '') }));
}
const fold = x => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/** The pair a piece is evidence for: its note names the field (its words or its column id), as the agents that ask the checks write it. */
export const pairOf = (pairs, p) => (p?.note ? pairs.find(x => fold(x.label) === fold(p.note) || fold(x.column) === fold(p.note)) || null : null);

/** The record: a study's values as a small table, each value a link to the quote that proves it (none: quiet, "No quote" in its tooltip);
 * another check's recorded and proposed value and the value's settled proof. */
export function recordCard(s, c) {
  const { lines } = recordLines(s, c);
  const pairs = valuePairs(s, c), pieces = (c.evidence || []).map((p, i) => ({ ...p, index: i }));
  const cell = x => { const p = pieces.find(q => pairOf([x], q)); return p ? `<a href="#ec-card-${p.index}" data-ec-goto="${p.index}">${esc(x.value)}</a>` : `<span class="ec-unquoted" title="No quote">${esc(x.value)}</span>`; };
  const rows = pairs.length ? [...pairs.map(x => [x.label, cell(x)]), ...lines.filter(([k]) => k !== 'Recorded').map(([k, v]) => [k, esc(v)])] : lines.map(([k, v]) => [k, esc(v)]);
  return `<section class="ec-values" data-ec-record aria-label="Record"><table>
    <thead><tr>${rows.map(([k]) => `<th scope="col">${esc(k)}</th>`).join('')}</tr></thead>
    <tbody><tr>${rows.map(([, v]) => `<td>${v}</td>`).join('')}</tr></tbody></table></section>`;
}
// a cell address (study:column~outcome@arm) as words: the column (and outcome), in sentence case
function fieldWords(key) {
  const rest = addressParts(key).cell.replace(/@arm\d+$/, '');
  const w = rest.split('~').map(x => x.replace(/_/g, ' ').trim()).filter(Boolean).join(', ');
  return w ? w[0].toUpperCase() + w.slice(1) : String(key);
}

/** One piece's card, before its clip is drawn: the source line, its found status, Open, the clip's placeholder and the quote or note. */
export function pieceCard(c, p, pair = null) {
  const i = p.index, found = foundWords(p);
  // a piece that proves one of the study's values is headed by that value ("Extent of resection: PR"), its file and page under the quote
  const head = uiBar({ kind: 'head', label: `${KIND_NAME[p.kind] || 'Evidence'} ${i + 1}`, id: `ec-card-${i}`,
    lead: { title: pair ? `${pair.label}: ${pair.value}` : sourceLine(p), level: 'h3' },
    status: { text: found, ch: FOUND_SLOT, id: `ec-found-${i}` },
    actions: DRAWN.has(p.kind) ? [{ id: `ec-open-${i}`, label: 'Open', icon: 'open', role: 'quiet', attrs: { 'data-ec-open': String(i) } }] : [] });
  const inputs = p.kind === 'derivation' ? derivationInputs(c, p) : [];
  const text = p.kind === 'text' || p.kind === 'derivation' ? (p.quote || p.note || '') : p.quote ? `“${p.quote}”` : '';
  return `<section class="ec-card" data-ec-card="${i}" data-ec-kind="${esc(p.kind)}" aria-labelledby="ec-card-${i}">${head}
    ${DRAWN.has(p.kind) ? `<div class="ec-clip" data-ec-clip="${i}" aria-busy="true"></div>` : ''}
    ${text ? `<p class="ec-quote">${esc(text)}</p>` : ''}
    ${pair ? `<p class="ec-note">${esc(sourceLine(p))}</p>` : p.note && p.kind !== 'text' && p.kind !== 'derivation' ? `<p class="ec-note">${esc(p.note)}</p>` : ''}
    ${inputs.length ? `<p class="ec-note">From ${inputs.map(j => `<a href="#ec-card-${j}" data-ec-goto="${j}">${esc(sourceLine(c.evidence[j]))}</a>`).join(', ')}</p>` : ''}
  </section>`;
}

// ---- drawing -------------------------------------------------------------------------------------------------------------------
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

/**
 * A drawer for one dialog: `draw(root, c)` fills the clips of check `c` under `root`, one at a time; a later draw (or `release`) drops
 * what an earlier one had not finished. PDFs opened for it are kept while the dialog is open (stepping back to a check is quick) and
 * destroyed by `release`.
 */
export function clipDrawer({ readFile = rel => activeFolder()?.read(rel) } = {}) {
  let turn = 0;
  const files = new Map();   // source -> Promise<{ bytes, hash }>
  const pdfs = new Map();    // source -> Promise<{ doc }>
  const bytesOf = src => {
    if (!files.has(src)) files.set(src, (async () => {
      const raw = await readFile(src);
      if (!raw) throw new Error('Source unavailable');
      const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
      return { bytes, hash: hex(await crypto.subtle.digest('SHA-256', bytes)) };
    })());
    return files.get(src);
  };
  const pdfOf = src => {
    if (!pdfs.has(src)) pdfs.set(src, (async () => {
      const { loadPdf } = await import('../lib/anchor.mjs');
      return loadPdf((await bytesOf(src)).bytes);
    })());
    return pdfs.get(src);
  };
  async function draw(root, c) {
    const mine = ++turn, current = () => mine === turn && root.isConnected;
    for (const slot of root.querySelectorAll('[data-ec-clip]')) {
      if (!current()) return;
      const p = c.evidence[Number(slot.dataset.ecClip)];
      try {
        const { hash } = await bytesOf(p.source);
        if (!current()) return;
        const words = foundWords(p, hash), st = root.querySelector(`#ec-found-${slot.dataset.ecClip}`);
        if (st && words) { st.textContent = words; st.title = words; }
        const node = p.kind === 'pdf-quote' ? await quoteClip(await pdfOf(p.source), p, current, slot.closest('dialog') || document.body, slot)
          : p.kind === 'pdf-box' ? await boxClip(await pdfOf(p.source), p)
          : p.kind === 'sheet-range' ? await sheetClip((await bytesOf(p.source)).bytes, p)
          : await imageClip((await bytesOf(p.source)).bytes, p);
        if (!current()) return;
        slot.replaceChildren(node);
      } catch (e) {
        if (!current()) return;
        slot.replaceChildren(Object.assign(document.createElement('p'), { className: 'ec-clip-empty', textContent: e?.message === 'Source unavailable' ? 'Source unavailable' : /^the quote is not/.test(e?.message) ? 'The quote is not in the file' : `Could not draw: ${e?.message || e}` }));
      }
      slot.removeAttribute('aria-busy');
    }
  }
  async function release() {
    turn++;
    const docs = [...pdfs.values()]; pdfs.clear(); files.clear();
    for (const d of docs) { try { (await d).doc.destroy?.(); } catch {} }
  }
  return { draw, release, hashOf: src => bytesOf(src).then(f => f.hash) };
}

const CLIP_W = 640;   // the width a box or image is drawn at; the canvas is scaled to the card by the stylesheet
const pageOf = p => Number(p.where?.page || p.locator?.page) || 0;

const RENDER_SCALE = 2;   // a page is drawn at this scale for cropping, then scaled to the card's text size (CLIP_LINE)

/**
 * A quote's window of its page (clipFrame): the quote's own column around it, filling the card's clip area, its lines filled with the
 * highlight colour, every card's text at one size (CLIP_LINE). The page is drawn off screen inside `parent` (the dialog, above the inert page
 * under it), and its text layer is read by its laid-out boxes.
 */
async function quoteClip({ doc }, p, current, parent, slot) {
  const { renderPage } = await import('../lib/anchor.mjs');
  const host = document.createElement('div');
  host.className = 'ec-render-host';
  parent.append(host);
  try {
    // a quote the reading on arrival did not find is not searched for again; one it found is on its recorded page; only a piece no one read
    // (an older ask) is looked for, on its first 60 pages
    if (p.found === false) throw new Error('the quote is not in the file');
    const first = pageOf(p), order = first ? [first] : Array.from({ length: Math.min(doc.numPages, 60) }, (_, k) => k + 1);
    for (const n of order) {
      if (!current()) return document.createElement('div');
      const stage = document.createElement('div');
      stage.className = 'stage';
      host.replaceChildren(stage);
      const vp = await renderPage(doc, n, stage, null, current, RENDER_SCALE);
      if (!vp) continue;
      // the quote is placed on the page's text runs by spanMatch (letters and digits only, as the reading on arrival matched it), so a table's
      // blank pieces between cells do not hide it; each run is read as a horizontal box (a rotated table's runs report their box on end)
      const layer = stage.querySelector('.textlayer'), lr = layer?.getBoundingClientRect(), u = lr?.width ? vp.width / lr.width : 1;
      const spans = layer ? [...layer.querySelectorAll('span')] : [];
      const m = spanMatch(spans.map(sp => sp.textContent), p.quote);
      if (!m) continue;
      // a run on end (a rotated table's text layer stands each run on its end, a line's thickness to the left of its glyphs) is laid flat
      const rel = r => ({ left: (r.left - lr.left) * u, top: (r.top - lr.top) * u, width: r.width * u, height: r.height * u });
      const onEnd = (sp, b) => b.height > b.width && sp.textContent.trim().length > 2;
      const boxOf = sp => { const b = rel(sp.getBoundingClientRect()); return onEnd(sp, b) ? { left: b.left + b.width, top: b.top, width: b.height, height: b.width } : b; };
      const boxes = [];
      for (let i = m.start[0]; i <= m.end[0]; i++) {
        const sp = spans[i], t = sp.textContent, len = t.length || 1, b = boxOf(sp);
        if (!t.trim()) continue;
        const from = i === m.start[0] ? m.start[1] : 0, to = i === m.end[0] ? m.end[1] : len;
        const node = sp.firstChild;
        if ((from > 0 || to < len) && node?.nodeType === 3 && !onEnd(sp, rel(sp.getBoundingClientRect()))) {
          // part of a run: the words' own rectangles (justified text spaces its letters unevenly)
          const r = document.createRange();
          r.setStart(node, Math.min(node.length, from)); r.setEnd(node, Math.min(node.length, to));
          boxes.push(...[...r.getClientRects()].filter(x => x.width > 0).map(rel));
        } else boxes.push({ ...b, left: b.left + b.width * from / len, width: b.width * (to - from) / len });
      }
      const runs = spans.filter(sp => sp.textContent.trim()).map(boxOf);
      const lineH = quoteLineHeight(boxes, runs) || 12 * RENDER_SCALE;
      const f = CLIP_LINE / lineH;   // drawn pixels per stage pixel
      const by = b => ({ left: b.left * f, top: b.top * f, width: b.width * f, height: b.height * f });
      const lines = runs.map(by), scaled = boxes.map(by);
      const frame = clipFrame(scaled, lines, { pageWidth: vp.width * f, pageHeight: vp.height * f, width: slot?.clientWidth || 640, height: slot?.clientHeight || 216 });
      if (!frame) continue;
      const src = stage.querySelector('canvas'), ratio = src.width / vp.width, dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
      const out = document.createElement('canvas');
      out.width = Math.round(frame.width * dpr); out.height = Math.round(frame.height * dpr);
      const g = out.getContext('2d'), k = ratio / f;   // source pixels per drawn pixel
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, frame.left * k, frame.top * k, frame.width * k, frame.height * k, 0, 0, out.width, out.height);
      g.fillStyle = `rgba(${getComputedStyle(document.documentElement).getPropertyValue('--hl').trim() || '49,94,184'},.28)`;
      for (const b of scaled) g.fillRect((b.left - frame.left) * dpr, (b.top - frame.top) * dpr, b.width * dpr, b.height * dpr);
      out.setAttribute('role', 'img'); out.setAttribute('aria-label', `Page ${n}: ${p.quote}`);
      out.className = 'ec-canvas ec-page';   // drawn at the slot's height (the stylesheet), so its width is the frame's
      return out;
    }
    throw new Error(`the quote is not on ${first ? `page ${first}` : 'the pages read'}`);
  } finally { host.remove(); }
}

/** A box of a page (locator { page, rect: { x1, y1, x2, y2 } } in PDF points), outlined. */
async function boxClip({ doc }, p) {
  const { regionCanvas } = await import('./reader-region.mjs');
  const rect = p.locator?.rect || p.locator?.box;
  const n = pageOf(p) || 1;
  if (!rect) throw new Error('the box has no rectangle');
  const pad = 12, r = { x1: Math.min(rect.x1, rect.x2) - pad, y1: Math.min(rect.y1, rect.y2) - pad, x2: Math.max(rect.x1, rect.x2) + pad, y2: Math.max(rect.y1, rect.y2) + pad };
  const canvas = await regionCanvas(doc, n, r, { width: CLIP_W * 2 });
  const g = canvas.getContext('2d'), k = canvas.width / (r.x2 - r.x1);
  g.strokeStyle = `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--hl').trim() || '49,94,184'})`;
  g.lineWidth = Math.max(2, k);
  g.strokeRect(pad * k, pad * k, canvas.width - 2 * pad * k, canvas.height - 2 * pad * k);
  canvas.className = 'ec-canvas'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Page ${n}, region`);
  return canvas;
}

/** A sheet's range as a small table: column letters, row numbers, two rows of context, the range's cells filled. */
async function sheetClip(bytes, p) {
  const { readXlsx } = await import('../lib/xlsx-read.mjs');
  const wb = await readXlsx(bytes);
  const loc = p.locator && typeof p.locator === 'object' ? p.locator : { range: String(p.locator || '') };
  const sheet = loc.sheet ? wb.sheets.find(x => x.name === loc.sheet) : wb.sheets[0];
  if (!sheet) throw new Error(`no sheet ${loc.sheet}`);
  const w = sheetWindow(sheet.rows, loc.range);
  if (!w) throw new Error(`${loc.range} is not a range`);
  const box = document.createElement('div');
  box.className = 'ec-sheet';
  box.innerHTML = `<table aria-label="${esc(`${sheet.name}!${loc.range}`)}"><thead><tr><th scope="col"></th>${w.cols.map(l => `<th scope="col">${esc(l)}</th>`).join('')}</tr></thead>
    <tbody>${w.rows.map(r => `<tr><th scope="row">${r.n}</th>${r.cells.map(x => `<td${x.marked ? ' data-ec-mark' : ''} title="${esc(x.text)}">${esc(x.text)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return box;
}

async function imageClip(bytes, p) {
  const type = /\.png$/i.test(p.source) ? 'image/png' : /\.webp$/i.test(p.source) ? 'image/webp' : /\.gif$/i.test(p.source) ? 'image/gif' : 'image/jpeg';
  const img = document.createElement('img');
  img.className = 'ec-canvas'; img.alt = p.note || p.source;
  img.src = URL.createObjectURL(new Blob([bytes], { type }));
  img.onload = () => URL.revokeObjectURL(img.src);
  return img;
}
