// Manuscript: the toolbar's Export and Import (.docx, Markdown, text) and the table a paper's analysis adds as an asset
// (views/manuscript.mjs re-exports these names).
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { store$get as get, store$update as update, store$projectGeneration as projectGeneration, store$recoveryOwner as recoveryOwner } from "../boot.mjs";
import { lib_manuscript$citations as citations, lib_manuscript$toMarkdown as toMarkdown, lib_manuscript$numbering as numbering, lib_manuscript$renderText as renderText } from "../boot.mjs";
import { withPackage } from '../lib/package-cites.mjs';
import { classifyStructure } from '../lib/manuscript-structure.mjs';
import { results as allResults } from '../lib/results.mjs';
import { download } from '../lib/figure.mjs';
import { lib_dialog$confirmAsk as confirmAsk } from "../boot.mjs";
import { putFile, getFile, getFileReference, deleteFile } from '../lib/files.mjs';
import { lib_workflow$projectName as projectName } from "../boot.mjs";
import { parseDocx } from '../lib/docx.mjs';
import { writeDocx } from '../lib/docx-write.mjs';
import { lib_markdown$parseMarkdown as parseMarkdown, lib_markdown$inlineMarkdown as inlineMarkdown } from "../boot.mjs";
import { exportBlinded } from './manuscript-submission.mjs';
import { failureText } from '../lib/failure-text.mjs';
import { citationStyle, refStyle, formatGroup, blocksOf, referenceList, manuscriptFigures, libraryRecords, assetLabel } from './manuscript-core.mjs';
import { review } from './manuscript-rail.mjs';

// ---- export ---------------------------------------------------------------

/**
 * The document as .docx, with the section and styles it came in with (or
 * Word-like defaults for a manuscript started here), citations rendered in the
 * chosen style, results as their values, and the reference list appended.
 */
/** An exported manuscript's file name: its own name, or the project's ("Spine fusion outcomes manuscript"), never a bare "manuscript". */
export const manuscriptFileName = (s, own = '') => String(own || '').replace(/\.docx$/i, '').trim()
  || `${String(projectName(s) || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim().slice(0, 80)} manuscript`.trim();
export async function exportDocx(rerender, { blocks: given = null, suffix = '', comments = null } = {}) {
  // the linked tables and figures as their data are now (views/paper-place.mjs)
  if (!given && (get().manuscript?.blocks || []).some(b => b.app?.key)) await (await import('./paper-place.mjs')).refreshManuscript().catch(() => '');
  const generation = projectGeneration(), owner = recoveryOwner(), source = JSON.stringify(get().manuscript || null);
  const s = get(), d = structuredClone(s.manuscript || { blocks: [], snapshot: {} });
  let blocks = structuredClone(given || d.blocks || []);
  const exportComments = structuredClone(comments || d.comments);
  // the title page and the statements Lykos generated, from the project as it is now (lib/front-matter.mjs); a blinded copy is given its blocks
  if (!given) blocks = (await import('../lib/front-matter.mjs')).withFrontMatter(blocks, s);
  const library = new Map(structuredClone(libraryRecords(s)).map(p => [p.key, p]));
  const res = new Map(structuredClone(allResults(s)).map(r => [r.key, r]));
  const numbers = numbering(blocks, withPackage(get(), blocks, d));
  const style = citationStyle(), numbered = style === 'numbered', referenceStyle = refStyle();
  const renderCite = keys => {
    const group = keys.map(key => ({ key, locator: '' }));
    const shown = formatGroup(group, library, numbers, { locator: false, style });
    return numbered ? shown.replace(/^\[|\]$/g, '') : shown;
  };
  // The list the document shows: cited works, table cells and notes included.
  const references = referenceList(library, numbers, { numbered, referenceStyle }).lines;
  // Figure images come from the project's files.
  const media = new Map();
  // Pictures in the text, and in the headers and footers of every section.
  const figures = manuscriptFigures(d, blocks), versions = new Map();
  try {
  for (const b of figures) {
    if (versions.has(b.img) && b.fileHash && versions.get(b.img) !== b.fileHash) throw new Error(`Figure ${b.name || b.img} names conflicting image versions.`);
    let fileHash = b.fileHash || versions.get(b.img);
    if (!fileHash) {
      fileHash = (await getFileReference(`img-${b.img}`, { owner }))?.hash;
      if (generation !== projectGeneration() || source !== JSON.stringify(get().manuscript || null)) throw new Error('The manuscript or project changed while verifying an older figure. Export the intended document again.');
      if (!fileHash) throw new Error(`Figure ${b.name || b.img} has no verified project-owned image. Reattach or reimport the intended file.`);
    }
    b.fileHash = fileHash; versions.set(b.img, fileHash);
    if (media.has(b.img)) continue;
    const blob = await getFile(`img-${b.img}`, { owner, expectedHash: fileHash });
    if (!blob) throw new Error(`Figure ${b.name || b.img} is unavailable. Reattach or reimport its image before exporting.`);
    media.set(b.img, { bytes: new Uint8Array(await blob.arrayBuffer()), mime: b.mime || blob.type || 'image/png' });
  }
  const blob = await writeDocx({ blocks, section: d.section, styles: d.styles, lists: d.lists, notes: d.notes, comments: exportComments, media, trackChanges: !!d.trackChanges,
    renderCite, references, recordOf: k => library.get(k),
    renderResult: k => { const am = k.match(/^(fig|tab):(.+)$/); if (am) { const a = (d.assets || []).find(y => y.id === am[2]); return a ? assetLabel(a, d.assets || []) : null; } return res.get(k)?.text ?? null; } });
  await saveFile(blob, manuscriptFileName(s, d.name) + suffix + '.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  if (!suffix && generation === projectGeneration()) rerender?.(`${blocks.length} paragraphs, ${references.length} references`);
  } catch (error) {
    if (generation === projectGeneration()) rerender?.(failureText('Could not export', error, { file: true, write: true }));
    throw error;
  }
}

export function exportMarkdown() {
  const s = get();
  const blocks = blocksOf();
  const library = new Map(libraryRecords(s).map(p => [p.key, p]));
  const res = new Map(allResults(s).map(r => [r.key, r]));

  const numbers = numbering(blocks, withPackage(s, blocks, s.manuscript || {}));
  // The list stands where the document keeps it: its reference list block, else under its References heading.
  const MARK = '\u0000references';
  const roles = classifyStructure(blocks);
  const under = blocks.some(b => b.type === 'bib') ? -1 : roles.findIndex((r, i) => r === 'references' && /^h[1-3]$/.test(blocks[i].type));
  const placed = blocks.flatMap((b, i) => b.type === 'bib' ? [{ ...b, type: 'p', text: MARK }] : i === under ? [b, { id: 'refs', type: 'p', text: MARK }] : [b]);
  const opts = { cite: group => formatGroup(group, library, numbers), result: r => res.get(r.key)?.text ?? null };
  // Formatting, lists and tables are written from the blocks' runs; a citation run or a token in the text is rendered as the reader sees it.
  const body = toMarkdown(placed, { lists: s.manuscript?.lists, text: b => inlineMarkdown(b, r => (r.cite ? opts.cite(r.cite.map(key => ({ key }))) : renderText(r.t ?? '', opts))) });

  // Only what the manuscript cites goes in the list: in citation order for a
  // numbered style, alphabetical for author–year.
  const refs = referenceList(library, numbers).lines;
  const out = body.includes(MARK) ? body.replace(MARK, refs.join('\n')) : refs.length ? `${body}\n## References\n\n${refs.join('\n')}\n` : body;
  download(out, `${manuscriptFileName(s)}.md`, 'text/markdown');
}

// ---- toolbar --------------------------------------------------------------

export async function exportBlindedDocx(rerender) {
  const generation = projectGeneration();
  const snapshot = () => JSON.stringify([get().manuscript || null, get().paper || null, libraryRecords(get()), citationStyle(), refStyle()]);
  const source = snapshot(), current = () => generation === projectGeneration() && source === snapshot();
  const status = text => { if (current()) rerender?.(text); };
  try {
    await exportBlinded(status, options => {
      if (!current()) throw new Error('The manuscript, author details or project changed during blinding review. Review the intended document again.');
      return exportDocx(status, options);
    }, structuredClone(libraryRecords(get())));
  } catch (error) { if (generation === projectGeneration()) rerender?.(failureText('Could not export', error, { file: true, write: true })); }
}

/**
 * Import a draft: .docx (Mendeley citations become library records and
 * citation tokens) or Markdown. An existing manuscript is replaced only after
 * the user confirms; the records are merged into the library, never
 * duplicated, matched by the same key the search sources use.
 */
export function importFile(rerender) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = '.docx,.md,.markdown,.txt';
  i.onchange = () => { if (i.files[0]) importManuscript(i.files[0], rerender); };
  i.click();
}

/** A .docx, Markdown or text file as the manuscript, after a yes if one exists. */
export async function importManuscript(file, rerender) {
  const generation = projectGeneration(), owner = recoveryOwner(), source = JSON.stringify(get().manuscript || null);
  const stored = []; let committed = false;
  const current = () => { if (generation !== projectGeneration() || source !== JSON.stringify(get().manuscript || null)) throw new Error('The project or manuscript changed. Choose the import again.'); };
  try {
    let blocks, records = [], citations = 0, section = null, styles = null, extra = {}, media = [];
    if (/\.docx$/i.test(file.name)) {
      const r = await parseDocx(new Uint8Array(await file.arrayBuffer()));
      blocks = r.blocks; records = r.records; citations = r.citations;
      section = r.section; styles = r.styles;
      extra = { lists: r.lists, notes: r.notes, comments: r.comments, trackChanges: r.trackChanges, results: r.results };
      media = r.media || [];
    } else { const md = parseMarkdown(await file.text()); blocks = md.blocks; extra = { lists: md.lists }; }
    current();
    if (!blocks.length) { rerender('Nothing readable in that file'); return; }
    if (blocksOf().length) {
      if (!await confirmAsk('Replace the current manuscript?', { detail: `${blocks.length} blocks from ${file.name}`, confirm: 'Replace', danger: true })) return;
      current();
    }
    // Parser-local image IDs must never replace another import's bytes.
    // Traverse shared header/footer parts once, including section breaks.
    const images = new Map(media.map(m => [m.id, { ...m, fresh: `im-${crypto.randomUUID()}` }]));
    const imported = { blocks, section, styles, ...extra }, seen = new WeakSet(), figures = [];
    const remap = value => {
      if (!value || typeof value !== 'object' || seen.has(value)) return; seen.add(value);
      if (value.type === 'figure') {
        const m = images.get(value.img);
        if (!m?.bytes) throw new Error(`Figure ${value.name || value.img} has no image bytes in the imported file.`);
        value.img = m.fresh; delete value.fileHash; figures.push({ block: value, image: m }); m.used = true;
      }
      for (const child of Object.values(value)) remap(child);
    };
    remap(imported);
    for (const m of images.values()) if (m.used) {
      current(); stored.push(`img-${m.fresh}`);
      m.hash = await putFile(`img-${m.fresh}`, new Blob([m.bytes], { type: m.mime }), { owner }); current();
    }
    for (const { block, image } of figures) block.fileHash = image.hash;
    current();
    let added = 0;
    update(s => {
      // a reference the library lacks is kept with the manuscript (its `references`), not added to the library: it is literature the
      // paper cites, not a record to screen (28 Oct 2026; before, 42 cited background papers waited in the screening)
      const references = [], keys = new Set(s.papers.map(p => p.key));
      for (const r of records)
        if (!keys.has(r.key)) { references.push(r); added++; }
      // A linked result keeps the value the file showed, so a changed analysis shows it as stale.
      s.manuscript = { ...imported, references, snapshot: { ...(extra.results || {}) }, name: file.name };
      delete s.manuscript.results;
      return s;
    });
    committed = true;
    rerender(`${blocks.length} blocks, ${citations} citations, ${records.length} references, ${added} kept with the manuscript`);
  } catch (err) {
    if (!committed) await Promise.allSettled(stored.map(id => deleteFile(id, { owner })));
    if (generation === projectGeneration()) rerender(failureText(`Could not import ${file.name}`, err, { file: true, steps: { format: 'Save it from Word as a .docx file, then import it again.' } }));
  }
}

/** A CSV table added to the manuscript's assets as its next table; returns the asset id. */
export async function addTableAsset(name, csvText, { caption = '' } = {}) {
  const generation = projectGeneration(), owner = recoveryOwner();
  const id = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const fileHash = await putFile(`asset-${id}`, new Blob([csvText], { type: 'text/csv' }), { owner });
  if (generation !== projectGeneration()) throw new Error('The project changed; the table was not added.');
  update(s => {
    s.manuscript = s.manuscript || { blocks: [], snapshot: {} };
    s.manuscript.assets = [...(s.manuscript.assets || []), { id, kind: 'table', name: name.endsWith('.csv') ? name : `${name}.csv`, type: 'text/csv', size: csvText.length, caption, fileHash, assetRef: `sha256:${fileHash}` }];
    return s;
  });
  return id;
}
