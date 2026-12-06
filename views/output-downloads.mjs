import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { EXPORTS } from '../lib/output-spec.mjs';
import { outputFiles, outputStem } from '../lib/output-render.mjs';
import { svgToPng } from '../lib/figure-draw.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";

const formats = {
  svg: ['SVG', 'image/svg+xml'], png: ['PNG', 'image/png'], pdf: ['PDF', 'application/pdf'],
  jpg: ['JPEG', 'image/jpeg'], jpeg: ['JPEG', 'image/jpeg'], gif: ['GIF', 'image/gif'],
  webp: ['WebP', 'image/webp'], avif: ['AVIF', 'image/avif'], bmp: ['BMP', 'image/bmp'], ico: ['ICO', 'image/x-icon'],
  tif: ['TIFF', 'image/tiff'], tiff: ['TIFF', 'image/tiff'],
  csv: ['CSV', 'text/csv'], xlsx: ['Excel workbook', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  docx: ['Word table', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
};

export const outputFormats = spec => spec.exports?.length ? spec.exports : EXPORTS[spec.kind] || [];

function downloadItem(label, run, report) {
  return { label, icon: 'download', run: async () => {
    try { await run(); }
    catch (err) { report(err.message || 'The file could not be downloaded.'); }
  } };
}

export function outputDownloadItems(state, spec, report, title = spec.title) {
  return outputFormats(spec).filter(ext => Object.hasOwn(formats, ext)).map(ext => downloadItem(formats[ext][0], async () => {
    const { files } = await outputFiles(state, spec, [ext], { folder: activeFolder(), svgToPng });
    if (!files.length) throw Error('This format is unavailable for the output.');
    await saveFile(files[0].data, outputStem({ title, id: spec.id }) + '.' + ext, formats[ext][1]);
  }, report));
}

export function tableDownloadItem(title, rows, report) {
  return downloadItem('CSV', async () => {
    const { writeDelimited } = await import('../lib/spreadsheet.mjs');
    await saveFile(writeDelimited(typeof rows === 'function' ? rows() : rows, {}), outputStem({ title }) + '.csv', formats.csv[1]);
  }, report);
}

export function fileDownloadItems(paths, report) {
  const folder = activeFolder();
  return folder ? Object.entries(paths || {}).filter(([ext, path]) =>
    Object.hasOwn(formats, ext) && typeof path === 'string' && path).map(([ext, path]) =>
    downloadItem(formats[ext][0], async () => saveFile(await folder.read(path), path.split('/').at(-1), formats[ext][1]), report)) : [];
}

function vectorDownloadItems(title, draw, report) {
  return ['svg', 'png'].map(ext => downloadItem(formats[ext][0], async () => {
    const svg = sanitizeSvg(await draw());
    if (!svg) throw Error('The figure is unavailable.');
    const bytes = ext === 'svg' ? svg : await svgToPng(svg);
    if (!bytes) throw Error('The figure could not be converted to PNG.');
    await saveFile(bytes, outputStem({ title }) + '.' + ext, formats[ext][1]);
  }, report));
}

function imageData(image, mime) {
  const comma = image.indexOf(','), value = image.slice(comma + 1);
  if (/;base64$/i.test(image.slice(0, comma))) return Uint8Array.from(atob(value), c => c.charCodeAt(0));
  if (mime === 'image/svg+xml') return new TextEncoder().encode(decodeURIComponent(value));
  return Uint8Array.from(value.replace(/%[a-f0-9]{2}/gi, byte => String.fromCharCode(parseInt(byte.slice(1), 16))), c => c.charCodeAt(0));
}

export function importedFigureDownloadItems(image, title, report) {
  const mime = /^data:(image\/(?:svg\+xml|png|jpe?g|gif|webp|avif|bmp|x-icon))[;,]/i.exec(image)?.[1].toLowerCase().replace('image/jpg', 'image/jpeg');
  if (!mime) return [];
  if (mime === 'image/svg+xml') return vectorDownloadItems(title, () => new TextDecoder().decode(imageData(image, mime)), report);
  const ext = Object.keys(formats).find(key => key !== 'jpg' && formats[key][1] === mime);
  return ext ? [downloadItem(formats[ext][0], () => saveFile(imageData(image, mime),
    outputStem({ title }) + '.' + ext, mime), report)] : [];
}

export function appFigureDownloadItems(state, key, title, report, item = null) {
  return vectorDownloadItems(title, async () => {
    const { drawApp } = await import('../lib/app-items.mjs');
    await (await import('../lib/flow-analysed.mjs')).flowReady(state);
    const drawn = await drawApp(state, key, { item });
    if (drawn.error) throw Error(drawn.error);
    if (drawn.svg) return drawn.svg;
    if (drawn.slot) {
      const [{ analysisOf }, { figureFor }] = await Promise.all([import('../lib/outcomes.mjs'), import('../lib/figures.mjs')]);
      return figureFor(analysisOf(state, drawn.slot), 'svg');
    }
    return '';
  }, report);
}
