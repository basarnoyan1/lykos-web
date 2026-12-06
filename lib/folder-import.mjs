// Import projects from folder…: a folder chosen with the browser's folder upload (every browser has one; nothing is linked, the files
// are copied), searched for the projects in it, at any depth: a project folder (`.lykos/project.json`, or its visible copy `Lykos project.json`
// where the upload left hidden folders out) and an exported project
// (`*.lykos.zip`). The person ticks the ones to bring in; each becomes a project in this app's storage, with the PDFs its records name
// that the folder holds, its rendered figures and its figure documents (lib/figure-sidecar.mjs). Nothing in the folder is changed.
import { lib_file_provenance$recordArticle as recordArticle, lib_file_provenance$syncArticle as syncArticle } from "../boot.mjs";
import { store$normalizeProject as normalizeProject, store$portableState as portableState } from "../boot.mjs";
import { discardFileReferences, putDocumentContent, putFile, documentHash } from './files.mjs';
import { websiteSnapshotHashes, articlePath } from './article-source.mjs';
import { lib_gzip$gzipText as gzipText } from "../boot.mjs";
import { keptId } from './kept-files.mjs';
import { lib_figures$idbFigureStore as idbFigureStore, lib_figures$isFigureHash as isFigureHash } from "../boot.mjs";
import { restoreSidecars, SIDECARS } from './figure-sidecar.mjs';
import { lib_projects$$ns as projects } from "../boot.mjs";
import { BACKUP_SUFFIX } from './backup.mjs';
import { lib_text$baseName as baseName } from "../boot.mjs";

import { isVisibleCopy, VISIBLE_COPY } from './project-format.mjs';

const PROJECT_FILE = /(?:^|\/)\.lykos\/project\.json$/;
/** A found project file's project: a visible copy as it is; a head (format 2) with the section files the upload holds beside it, joined
 * (lib/projects.mjs). A head whose sections did not all come is an error that says so, never a project without them. */
async function projectOf(f, root, byPath) {
  let text;
  try {
    if (pathOf(f).endsWith('.gz')) {
      const { inflated } = await import('./inflate.mjs');
      text = await new Response(inflated(new Uint8Array(await f.arrayBuffer()))).text();
    } else text = await f.text();
  } catch (err) { throw new Error(`the project file could not be read (${err?.message || err})`); }
  return projects.projectFromFiles(text, rel => byPath.get(under(root, rel)) || null);
}
const pathOf = f => String(f.webkitRelativePath || f.relativePath || f.name || '');
const under = (root, rel) => (root ? `${root}/${rel}` : rel);
const MAX_DEPTH = 6;   // folders below the one chosen; deeper project files are not looked for

// Folders a project search never needs: a version store, packages, and the copies a project keeps of itself.
const SKIP_DIR = /^(?:\.git|node_modules|\.Trash)$/, SKIP_LYKOS = /^(?:backups|cache)$/;

/**
 * The files of a folder the browser granted (showDirectoryPicker: Chrome, Edge), hidden folders included: a folder upload leaves out a
 * hidden folder such as `.lykos`, where a project keeps its data, so the projects in it were not found. Each File carries `relativePath`
 * from the chosen folder's name, as an upload's webkitRelativePath does. `maxDepth` folders down at most.
 */
export async function filesFromHandle(dir, { maxDepth = MAX_DEPTH + 2 } = {}) {
  const out = [];
  const walk = async (h, path, depth, inLykos) => {
    for await (const [name, child] of h.entries()) {
      const rel = `${path}/${name}`;
      if (child.kind === 'directory') {
        if (depth >= maxDepth || SKIP_DIR.test(name) || (inLykos && SKIP_LYKOS.test(name))) continue;
        await walk(child, rel, depth + 1, inLykos || name === '.lykos');
      } else {
        // a file the walk may not read, or one removed meanwhile, is left out and counted (out.skipped), not the end of the import
        let file; try { file = await child.getFile(); } catch { out.skipped = (out.skipped || 0) + 1; continue; }
        Object.defineProperty(file, 'relativePath', { value: rel });
        out.push(file);
      }
    }
  };
  await walk(dir, dir.name, 0, false);
  return out;
}

/**
 * The files of a folder dropped on the page (its entries, DataTransferItem.webkitGetAsEntry, taken in the drop event: every browser), hidden folders included, each with
 * `relativePath` from the dropped folder's name. Null when what was dropped holds no folder. Unreadable files are counted (out.skipped).
 */
export async function filesFromDrop(entries, { maxDepth = MAX_DEPTH + 2 } = {}) {
  const roots = [...(entries || [])].filter(e => e?.isDirectory);
  if (!roots.length) return null;
  const out = [];
  const list = dir => new Promise(resolve => { const r = dir.createReader(), all = []; const next = () => r.readEntries(b => { if (!b.length) resolve(all); else { all.push(...b); next(); } }, () => resolve(all)); next(); });
  const fileOf = e => new Promise(resolve => e.file(resolve, () => resolve(null)));
  const walk = async (dir, path, depth, inLykos) => {
    for (const e of await list(dir)) {
      const rel = `${path}/${e.name}`;
      if (e.isDirectory) { if (depth < maxDepth && !SKIP_DIR.test(e.name) && !(inLykos && SKIP_LYKOS.test(e.name))) await walk(e, rel, depth + 1, inLykos || e.name === '.lykos'); continue; }
      const file = await fileOf(e);
      if (!file) { out.skipped = (out.skipped || 0) + 1; continue; }
      Object.defineProperty(file, 'relativePath', { value: rel });
      out.push(file);
    }
  };
  for (const root of roots) await walk(root, root.name, 0, false);
  return out;
}

/** Whether an upload holds any hidden project folder: none means the browser may have left `.lykos` out. */
export const sawLykos = files => [...files].some(f => /(?:^|\/)\.lykos\//.test(pathOf(f)));

/**
 * What the import says when it finds no project in `folder`. An upload with no `.lykos` anywhere was probably made by a browser that leaves hidden
 * folders out (Safari, Firefox); the way in that includes them is dropping the folder on the page (filesFromDrop). Lykos no longer writes the
 * visible copy that once made an upload work (9 Nov 2026, lib/project-format.mjs), so the note does not send anyone to the desktop app.
 */
export const noProjectsNote = (folder, files) => (sawLykos(files)
  ? `No projects found in ${folder}`
  : `No projects found in ${folder}. This browser’s folder upload skips hidden folders: drop the folder on this page instead`);

/**
 * The projects in an uploaded folder: `[{ key, kind: 'folder' | 'export', root, file, name, type, records, pdfs, missing }]`, sorted by
 * name. The chosen folder's own name is the first part of every path; `root` is a project folder's path from there. A project file
 * that does not parse is listed with its `error`, never as an empty project.
 */
export async function findProjects(files) {
  const list = [...files];
  const byPath = new Map(list.map(f => [pathOf(f), f]));
  const out = [];
  for (const f of list) {
    const p = pathOf(f), name = baseName(p), hidden = PROJECT_FILE.test(p), visible = isVisibleCopy(name);
    const root = hidden ? p.replace(/(?:^|\/)\.lykos\/project\.json$/, '') : visible ? p.slice(0, -name.length).replace(/\/$/, '') : '';
    if (visible && (byPath.has(under(root, '.lykos/project.json')) || (name.endsWith('.gz') && byPath.has(under(root, VISIBLE_COPY))))) continue;
    if ((hidden || visible) && p.split('/').length - 2 <= MAX_DEPTH + 1) {
      try {
        const data = await projectOf(f, root, byPath);
        const papers = data.papers || [];
        const named = papers.filter(x => x.pdfRel);
        const held = named.filter(x => byPath.has(under(root, x.pdfRel))).length;
        out.push({ key: p, kind: 'folder', root, file: f, name: String(data.project?.name || data.paper?.title || baseName(root) || 'Project'),
          type: String(data.project?.researchType || ''), records: papers.length, pdfs: held, missing: named.length - held });
      } catch (err) { out.push({ key: p, kind: 'folder', root, file: f, name: baseName(root) || 'Project', error: String(err?.message || err) }); }
    } else if (p.endsWith(BACKUP_SUFFIX) && !/\/\.lykos\//.test(`/${p}`)) {
      out.push({ key: p, kind: 'export', root: p.slice(0, p.lastIndexOf('/')), file: f, name: f.name.slice(0, -BACKUP_SUFFIX.length), type: '', records: null, pdfs: null, missing: 0 });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Remove an interrupted import's owner-specific references. Its content hashes may still be used elsewhere. */
export async function discardUnpublishedFiles(owner) {
  const figures = idbFigureStore(owner);
  await discardFileReferences(owner);
  for (const figure of await figures.list()) await figures.remove(figure.hash);
}

/**
 * One found project into this app's storage: its project file as the project, the PDFs its records name (copied, the record then
 * holds a copy, not a path), its figures and its figure documents. An export goes through Import project… (lib/project-backup.mjs).
 * Returns `{ id, name, pdfs }`.
 */
export async function importFound(found, files, { onFile = () => {} } = {}) {   // onFile(name): a PDF was read or copied (two steps each)
  if (found.kind === 'export') { const r = await (await import('./project-backup.mjs')).restoreBackupFile(found.file); return { id: r.id, name: r.name, pdfs: r.files }; }
  const byPath = new Map([...files].map(f => [pathOf(f), f]));
  const data = normalizeProject(portableState(await projectOf(found.file, found.root, byPath)), { source: `${found.root}/.lykos/project.json` });
  delete data.saveToken;
  // Each PDF the folder holds is fingerprinted first: the record carries the hash of the bytes copied (a PDF is read by that hash), and
  // the copy is stored under the new project before the project appears in the list.
  const papers = data.papers || [], toCopy = [];
  data.papers = [];
  for (const p of papers) {
    const file = p.pdfRel ? byPath.get(under(found.root, p.pdfRel)) : null;
    const copy = { ...p };
    if (file) {
      const hash = await documentHash(await file.arrayBuffer());
      if (p.pdfHash && p.pdfHash !== hash) throw new Error(`The PDF at ${p.pdfRel} differs from its recorded version`);
      copy.pdf = true; copy.pdfHash = hash; toCopy.push([p.id, file, hash]); onFile(file.name);
    }
    else if (p.pdfRel || copy.pdfMode === 'link' || copy.pdfMode === 'folder') { copy.pdf = null; delete copy.pdfHash; }
    delete copy.pdfRel; if (copy.pdfMode === 'link' || copy.pdfMode === 'folder') delete copy.pdfMode;
    // the file keeps how it was first obtained; one with no account came in from this folder (lib/file-provenance.mjs)
    if (copy.pdf) recordArticle(copy, { from: { kind: 'folder' } }); else syncArticle(copy);
    data.papers.push(copy);
  }
  const name = String(data.project?.name || found.name).slice(0, 160);
  let pdfs = 0;
  const id = await projects.addAppProject(data, name, async owner => {
    for (const [paperId, file, hash] of toCopy) {
      if (await putFile(paperId, file, { owner }) !== hash) throw new Error(`the PDF of ${paperId} changed while it was copied`);
      pdfs++; onFile(file.name);
    }
    for (const hash of websiteSnapshotHashes(data.papers)) {
      const path = articlePath(hash), file = byPath.get(under(found.root, path));
      if (!file) throw new Error(`The saved website article ${path} is missing from the folder`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (await documentHash(bytes) !== hash) throw new Error(`The saved website article ${path} differs from its recorded version`);
      await putDocumentContent(bytes);
    }
    for (const search of data.searches || []) {
      const raw = search.raw;
      if (raw?.kept !== 'folder') continue;
      const file = byPath.get(under(found.root, raw.rel));
      if (!file) throw new Error(`The original import ${raw.rel} is missing from the folder`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (await documentHash(bytes) !== raw.sha256) throw new Error(`The original import ${raw.rel} differs from its recorded version`);
      const key = 'raw-import:' + raw.sha256, gz = await gzipText(bytes);
      await putFile(key, gz, { owner });
      raw.kept = 'store'; raw.key = key; raw.stored = gz.size; delete raw.rel;
    }
    const figures = idbFigureStore(owner);
    const dir = `${under(found.root, '.lykos')}/`;
    for (const [p, f] of byPath) {
      if (!p.startsWith(dir)) continue;
      const rest = p.slice(dir.length), fig = /^figures\/([0-9a-f]+)\.svg$/.exec(rest);
      if (fig && isFigureHash(fig[1])) await figures.put(fig[1], await f.text());
    }
    const sidecars = [];
    // a record kept gzip (the adoption record's adopted.json.gz, lib/side-gz.mjs, work queue row 33) is read as its text; the plain one wins
    for (const s of Object.values(SIDECARS)) {
      const f = byPath.get(`${dir}${s.file}`), z = !f && s.gz ? byPath.get(`${dir}${s.file}.gz`) : null;
      if (f) sidecars.push({ name: s.name, text: await f.text() });
      else if (z) sidecars.push({ name: s.name, text: new TextDecoder().decode(await (await import('./side-gz.mjs')).gunzipBytes(new Uint8Array(await z.arrayBuffer()))) });
    }
    if (sidecars.length) await restoreSidecars(sidecars, owner, data.researchLedger?.projectId);
    // the Word files the registered manuscript names (the manuscript, a supplement) are kept with the copy: the reader reads them with no
    // folder open (lib/kept-files.mjs); a file not in the upload is left out, and the reader says so
    const reg = data.externalOutputs?.manuscript, docs = [reg?.file, ...(reg?.files || []).map(f => f?.file)].filter(f => typeof f === 'string' && /\.docx$/i.test(f));
    for (const rel of new Set(docs)) { const f = byPath.get(under(found.root, rel)); if (f) await putFile(keptId(rel), f, { owner }); }
  });
  return { id, name, pdfs };
}
