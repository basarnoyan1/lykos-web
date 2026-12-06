// The summary page's tables and figures as files (plan §4.15j, "Tables and figures as files"). The owner, 18 Nov 2026: "add into the html
// export thing the option to be able to export all the figures tables in the app in png or pdf etc whichever is necessary". Export
// summary page's option writes one zip beside the page: each figure the page shows as a vector PDF and a PNG, each table as Word and
// Excel, and the study-selection flow. The files are drawn from the models the page's own export rendered (results-page.mjs onModel), so
// a large review renders once. Only the outputs the page shows go in: a table the page leaves out (one that lists records the review did
// not include) is left out here too. It is written only when asked; Keep summary page updated never writes it.
import { flowOptions, flowReady } from './flow-analysed.mjs';
import { modelFiles, fileStem } from './output-render.mjs';
import { figureTokens } from './figure-style.mjs';
import { prismaFlow } from './prisma-flow.mjs';
import { prismaData } from './prisma-counts.mjs';
import { svgToPdf } from './svg-pdf.mjs';
import { zip } from './zip.mjs';
import { ARCHIVE } from './folder-map.mjs';
import { ensureDir } from './project-folder.mjs';

/** What each kind is written as: what a journal takes for a figure (vector PDF, a PNG for a reviewer's screen), a table as people edit it. */
export const FILE_FORMATS = { figure: ['pdf', 'png'], table: ['docx', 'xlsx'] };
export const FILES_TAIL = 'tables and figures';

export { fileStem };

/**
 * The zip's entries: [{ name, data }] under Figures/ and Tables/, and what was not written ("Figure 2: PNG"). `outputs` are the snapshot's
 * (id, title, kind, place), `models` the live models by id. `svgToPng` rasterises (absent in Node: the PNGs are then named in `skipped`).
 */
export async function tablesAndFigures(s, outputs, models, { svgToPng = null, progress = () => {}, flow = true } = {}) {
  const entries = [], skipped = [], used = new Set(), style = figureTokens(null, { medium: 'export' });
  const unique = (dir, stem, ext) => { let n = `${dir}/${stem}.${ext}`, k = 2; while (used.has(n.toLowerCase())) n = `${dir}/${stem} (${k++}).${ext}`; used.add(n.toLowerCase()); return n; };
  const list = outputs.filter(o => models.has(o.id));
  for (const [i, o] of list.entries()) {
    const { spec, model } = models.get(o.id), kind = spec.kind === 'chart' ? 'figure' : 'table';
    progress(i, list.length, o.title);
    const stem = fileStem(o), dir = kind === 'figure' ? 'Figures' : 'Tables';
    try {
      const r = await modelFiles(s, spec, model, FILE_FORMATS[kind], { svgToPng, style });
      for (const f of r.files) entries.push({ name: unique(dir, stem, f.ext), data: f.data });
      for (const x of r.skipped) skipped.push(`${stem}: ${x.toUpperCase()}`);
    } catch (err) { skipped.push(`${stem}: ${String(err?.message || err).slice(0, 120)}`); }
  }
  // the study-selection flow, as the page and the bundle draw it from the review's counts
  if (flow && (s.papers || []).length) {
    try {
      await flowReady(s);
      const svg = prismaFlow(prismaData(s), flowOptions(s, { style }));
      entries.push({ name: unique('Figures', 'Study selection flow', 'pdf'), data: svgToPdf(svg, { title: 'Study selection flow' }) });
      const png = svgToPng ? await svgToPng(svg).catch(() => null) : null;
      if (png) entries.push({ name: unique('Figures', 'Study selection flow', 'png'), data: png }); else skipped.push('Study selection flow: PNG');
    } catch (err) { skipped.push(`Study selection flow: ${String(err?.message || err).slice(0, 120)}`); }
  }
  progress(list.length, list.length, '');
  return { entries, skipped };
}

/** The zip's bytes. */
export async function filesZip(entries) {
  const z = await zip(entries);
  return z instanceof Uint8Array ? z : new Uint8Array(await z.arrayBuffer());
}

/**
 * Writes the zip beside its page: "<page name> tables and figures.zip" ("Sham summary 2026-11-18 1703 tables and figures.zip"), the zips
 * of the same stem's earlier pages moved to Old versions/, as the page's are. `page` is the page's file name, `stem` its stem.
 */
export async function writeFilesZip(folder, bytes, { page, stem }) {
  const out = `${page.replace(/\.html$/i, '')} ${FILES_TAIL}.zip`;
  const names = (await folder.list('')).filter(e => !e.dir).map(e => e.name);
  const mine = names.filter(n => n !== out && n.startsWith(`${stem} `) && n.endsWith(` ${FILES_TAIL}.zip`));
  if (names.includes(out)) await folder.replaceBytes(out, bytes); else await folder.writeBytes(out, bytes);
  const archived = [];
  for (const n of mine) {
    const to = `${ARCHIVE}/${n}`;
    if ((await folder.stat(to)).exists) continue;
    await ensureDir(folder, ARCHIVE);
    await folder.rename(n, to);
    archived.push(to);
  }
  return { written: out, archived };
}
