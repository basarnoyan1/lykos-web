// A figure on the page it prints on (row 66 (c); the owner, 22 Nov 2026: a journal style should show how the figure would look on the journal's
// published page, not only as settings). The page is the journal style's measured trim, margins and text columns (journals addon data, the
// same numbers Manuscript › View › Journal lays the manuscript out with); a manuscript style or the house style is a manuscript page (US
// Letter, one-inch margins, one column). The figure is the printed drawing (output-render.mjs chartSvg with its appearance: the style's face,
// type size and print width), set at the head of the text block at its print size: in one column when it fits one, across the block when not,
// as journals float a figure to the top of a page. The text columns are the page's grey: no words are invented for them.
import { lib_text$esc as esc } from "../boot.mjs";
import { tableStyle } from './output-appearance.mjs';
import { lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";

const INCH = 96;   // the styles' page boxes are CSS pixels, 96 to the inch
/** A manuscript page: US Letter, one-inch margins, one column. */
export const MANUSCRIPT_PAGE = Object.freeze({ page: { width: 8.5 * INCH, height: 11 * INCH, margin: [INCH, INCH, INCH, INCH] }, columns: 1, gap: 0 });

/** The page a style prints on: a journal style's measured page, else the manuscript page. */
export function pageOf(style) {
  const p = style?.page, m = p?.margin;
  if (!(p?.width > 0 && p?.height > 0 && Array.isArray(m) && m.length === 4)) return { ...MANUSCRIPT_PAGE, journal: '' };
  const columns = Math.max(1, Math.round(Number(style.columns) || 1));
  return { page: p, columns, gap: columns > 1 ? Number(style.gap) || 0 : 0, journal: style.label || '' };
}

/** The printed figure's size in CSS pixels, from its width and height in inches (publicationSvg), else its viewBox at 72 points to the inch. */
function sizeOf(svg) {
  const root = /^<svg\b[^>]*>/.exec(svg)?.[0] || '';
  const inch = k => { const v = new RegExp(`\\s${k}="([\\d.]+)in"`).exec(root)?.[1]; return v ? Number(v) * INCH : 0; };
  const box = /viewBox="([^"]+)"/.exec(root)?.[1].split(/[\s,]+/).map(Number) || [];
  const w = inch('width') || (box[2] > 0 ? box[2] * INCH / 72 : 0), h = inch('height') || (box[2] > 0 && box[3] > 0 ? w * box[3] / box[2] : 0);
  return { root, w, h };
}

/**
 * The page as one drawing: { svg, facts } or null when the figure has no size. `figureSvg` is the printed figure, `style` the journal style
 * (or null), `label` the drawing's accessible name. `facts` says what the page is, in words, for the line under it.
 */
export function pagePreview(figureSvg, style, { label = 'Figure on the printed page' } = {}) {
  const { root, w: fw0, h: fh0 } = sizeOf(String(figureSvg || ''));
  if (!root || !(fw0 > 0 && fh0 > 0)) return null;
  const layout = pageLayout(style, fw0);
  const { page, x, y } = layout;
  const { width: fw, height: fh, scale, columns } = pageContents(layout, fh0);
  const cols = columns.map(({ x, y, width, height }) =>
    `<rect class="pg-text" x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}"/>`).join('');
  const inner = root.replace(/\s(width|height|x|y)="[^"]*"/g, '').replace(/>$/, ` x="${n(x)}" y="${n(y)}" width="${n(fw)}" height="${n(fh)}">`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="pg-sheet" width="${n(page.width)}" height="${n(page.height)}" viewBox="0 0 ${n(page.width)} ${n(page.height)}" role="img" aria-label="${esc(label)}">`
    + `<rect class="pg-paper" x="0" y="0" width="${n(page.width)}" height="${n(page.height)}"/>${cols}`
    + `${inner}${String(figureSvg).slice(root.length)}</svg>`;
  return { svg, facts: pageFacts(layout, fw, scale, 'figure') };
}

const n = v => Math.round(v * 10) / 10;

function pageLayout(style, width) {
  const { page, columns, gap, journal } = pageOf(style), [top, right, bottom, left] = page.margin.map(Number);
  const blockWidth = page.width - left - right, blockHeight = page.height - top - bottom;
  const columnWidth = (blockWidth - (columns - 1) * gap) / columns;
  const printWidth = width || blockWidth;
  // A measured column and its journal's stated width can differ by a point or two, e.g. 84.8 vs 85 mm.
  const across = printWidth > columnWidth * 1.02;
  return { page, columns, gap, journal, x: left, y: top, blockWidth, blockHeight, columnWidth, printWidth, across };
}

function pageContents(layout, printHeight) {
  const { printWidth, across, blockWidth, blockHeight, columnWidth, gap, x, y } = layout;
  const scale = Math.min(1, across ? blockWidth / printWidth : 1, blockHeight / printHeight);
  const height = printHeight * scale, under = Math.min(blockHeight, height + gap + 12);
  const columns = Array.from({ length: layout.columns }, (_, i) => {
    const taken = across || i === 0 ? under : 0;
    return { x: x + i * (columnWidth + gap), y: y + taken, width: columnWidth, height: blockHeight - taken };
  }).filter(col => col.height > 1);
  return { width: printWidth * scale, height, scale, columns };
}

function pageFacts({ page, columns, journal, across }, width, scale, noun) {
  const inches = v => `${Math.round(v / INCH * 100) / 100}`;
  const where = columns === 1 ? 'the text width' : across ? `across ${columns} columns` : `one of ${columns} columns`;
  return `${journal ? `${journal} page` : 'Manuscript page'}, ${inches(page.width)} × ${inches(page.height)} in; the ${noun} ${inches(width)} in wide, ${where}${scale < 1 ? ', set smaller to fit' : ''}`;
}

/** Place the printed table on the same page as a figure, measuring its wrapped rows before scaling. */
export function drawTablePage(host, { html, title, appearance, style }) {
  const layout = pageLayout(style, appearance?.width * INCH);
  const { page, x, y, printWidth } = layout;
  host.innerHTML = `<div class="pg-table-sheet" style="--pg-w:${page.width}px;--pg-h:${page.height}px">
    <div class="pg-table" style="--pg-x:${x}px;--pg-y:${y}px;--pg-w:${printWidth}px">
      <div${tableStyle(appearance || {})}><p>${esc(title)}</p>${html}</div>
    </div>
  </div><figcaption class="meta"></figcaption>`;
  const sheet = host.firstElementChild, content = sheet.firstElementChild;
  const { width, scale, columns } = pageContents(layout, content.offsetHeight);
  content.style.transform = `scale(${scale})`;
  sheet.insertAdjacentHTML('beforeend', columns.map(({ x, y, width, height }) =>
    `<div aria-hidden="true" class="pg-text" style="--pg-x:${n(x)}px;--pg-y:${n(y)}px;--pg-w:${n(width)}px;--pg-h:${n(height)}px"></div>`).join(''));
  host.lastElementChild.textContent = pageFacts(layout, width, scale, 'table');
  const fit = () => { if (host.clientWidth) sheet.style.zoom = Math.min(1, host.clientWidth / page.width); };
  fit();
  watchWidth(host, fit);
}
