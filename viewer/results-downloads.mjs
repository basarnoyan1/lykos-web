// The summary page's downloads (plan §4.15j, "Tables and figures as files"). The owner, 18 Nov 2026: "i need to be able to export the tables
// figures in that html with the button". A table or figure's page has Download (a figure as PDF, PNG or SVG and its numbers as CSV or Excel; a table as Excel, Word or CSV)
// and Tables and figures has Download all, one zip in the app's own layout (lib/results-files.mjs): Figures/ as PDF and PNG, Tables/ as Word
// and Excel. Every file is made in the page from the model it holds, with the app's own writers; nothing is fetched. A PNG is drawn through
// a data: image (the page's policy allows img-src data:) and read back from the canvas as a data: URL, so no Blob is read; the one Blob is
// the file handed to the browser to save.
import { chartSvg, outputCsv, outputXlsx, outputDocx, fileStem } from '../lib/output-render.mjs';
import { svgToPdf } from '../lib/svg-pdf.mjs';
import { rasterPlan } from '../lib/figure-draw.mjs';
import { setPngDpi } from '../lib/png-meta.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import { zip } from '../lib/zip.mjs';

export const FORMATS = {
  figure: [['pdf', 'PDF'], ['png', 'PNG'], ['svg', 'SVG']],
  table: [['xlsx', 'Excel'], ['docx', 'Word'], ['csv', 'CSV']],
};
// a figure's numbers, as the app's Download of a saved figure gives them (lib/output-spec.mjs EXPORTS.chart: svg, pdf, png, csv, xlsx)
export const FIGURE_DATA = [['csv', 'CSV of the numbers'], ['xlsx', 'Excel of the numbers']];
/**
 * What an output's Download offers, as the app's does (views/output-downloads.mjs outputFormats): its spec's own `exports` when it names them,
 * else every format of its kind, a figure's numbers included.
 */
export function formatsOf(kind, spec = null) {
  const all = kind === 'figure' ? [...FORMATS.figure, ...FIGURE_DATA] : FORMATS.table;
  const named = Array.isArray(spec?.exports) && spec.exports.length ? spec.exports : null;
  const kept = named ? all.filter(([ext]) => named.includes(ext)) : all;
  return kept.length ? kept : all;
}
const TYPES = { pdf: 'application/pdf', png: 'image/png', svg: 'image/svg+xml', csv: 'text/csv', zip: 'application/zip',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const style = () => figureTokens(null, { medium: 'export' });
const b64 = text => btoa(unescape(encodeURIComponent(text)));

/** PNG bytes of an SVG at the export size (lib/figure-draw.mjs rasterPlan), on white, with its resolution recorded. */
export async function pngOf(svg) {
  const size = rasterPlan(svg), img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('The figure could not be drawn')); img.src = `data:image/svg+xml;base64,${b64(svg)}`; });
  const c = document.createElement('canvas');
  c.width = size.width; c.height = size.height;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'white'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const bin = atob(c.toDataURL('image/png').split(',')[1]), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return setPngDpi(bytes, size.dpi);
}

/** One output's file in format `ext`: { name, data } (bytes, text or a Blob as the writers give them); `tokens` draw a figure in place of the house's. */
export async function fileOf(o, m, ext, { tokens = null } = {}) {
  const name = `${fileStem(o)}.${ext}`;
  if (ext === 'csv') return { name, data: outputCsv(m) };
  if (ext === 'xlsx') return { name, data: await outputXlsx(m) };
  if (ext === 'docx') return { name, data: await outputDocx(m) };
  const svg = chartSvg(m, { style: tokens || style() });
  if (ext === 'svg') return { name, data: svg };
  if (ext === 'pdf') return { name, data: svgToPdf(svg, { title: o.title }) };
  return { name, data: await pngOf(svg) };
}

/** Hands a file to the browser to save. */
export function save({ name, data }) {
  const ext = name.split('.').pop(), url = URL.createObjectURL(new Blob([data], { type: TYPES[ext] || 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.hidden = true;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Every output the page shows, as the app's zip lays them out; `progress(i, n)` while it works. Answers { name, data, count, failed }. */
export async function allFiles(outputs, project, { progress = () => {} } = {}) {
  const entries = [], failed = [], list = outputs.filter(o => o.model), used = new Set();
  // a figure in parts shares its place: the second part's files are "… (2)"
  const unique = n => { let x = n, k = 2; while (used.has(x.toLowerCase())) x = n.replace(/(\.[a-z]+)$/, ` (${k++})$1`); used.add(x.toLowerCase()); return x; };
  for (const [i, o] of list.entries()) {
    progress(i, list.length);
    const kind = o.kind === 'figure' ? 'figure' : 'table', dir = kind === 'figure' ? 'Figures' : 'Tables';
    for (const ext of kind === 'figure' ? ['pdf', 'png'] : ['docx', 'xlsx']) {
      try { const f = await fileOf(o, o.model, ext); entries.push({ name: unique(`${dir}/${f.name}`), data: f.data }); }
      catch { failed.push(`${fileStem(o)}.${ext}`); }
    }
  }
  const stem = String(project || 'Summary').replace(/[\\/:*?"<>|]+/g, ' ').trim();
  return { name: `${stem} tables and figures.zip`, data: await zip(entries), count: entries.length, failed };
}
