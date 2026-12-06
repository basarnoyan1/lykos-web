// Back up a project to one .lykos.zip and restore one as a new project in the
// app's storage (lib/backup.mjs holds the format and the checks). Amendment
// "Workspace: backup, dashboard, tasks, timeline and translation".
//
// What a backup holds: the project with its figures written in and without
// connection keys, and every stored file it names — PDF copies, manuscript
// images and assets, kept raw imports — plus a folder project's PDFs read from
// its folder, and the two figure documents (`.lykos/figure-registry.json`, the
// decisions on figure checks, and `figure-style.json`) when the project has them.
// A PDF linked where it lies on disk is included when it can be
// read now; one that cannot (a moved file, a folder not granted) is counted
// and said. A restore never replaces a project: it adds a new one in the
// app's storage, and opening it is a separate, confirmed step.
import { store$persist as persist, store$saveError as saveError, store$get as get, store$recoveryOwner as recoveryOwner, store$exportableState as exportableState, store$normalizeProject as normalizeProject, store$portableState as portableState, store$assertProject as assertProject, store$whenWhole as whenWhole } from "../boot.mjs";
import { lib_late_abstracts$whenReady as whenReady } from "../boot.mjs";
import { lib_gzip$gzipText as gzipText, lib_gzip$textOf as textOf } from "../boot.mjs";
import { lib_figures$inlineFigures as inlineFigures, lib_figures$idbFigureStore as idbFigureStore } from "../boot.mjs";
import { cacheFigureStore } from './figure-cache.mjs';
import { getFileReference, getFile, putFile, putDocumentContent, getBytes } from './files.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { lib_native$inDesktop as inDesktop, lib_native$allowFoldersNative as allowFoldersNative } from "../boot.mjs";
import { lib_fsys$folderAtPath as folderAtPath } from "../boot.mjs";
import { lib_projects$$ns as projects } from "../boot.mjs";
import { sidecarTexts, restoreSidecars } from './figure-sidecar.mjs';
import { buildBackup, readBackup, manuscriptFiles, backupName, sha256, BACKUP_SUFFIX } from './backup.mjs';
import { lib_text$isoDay as isoDay } from "../boot.mjs";
import { lib_file_provenance$relPath as relPath, lib_file_provenance$syncArticle as syncArticle } from "../boot.mjs";
import { keptId } from './kept-files.mjs';
import { websiteSnapshotBytes, websiteSnapshotHashes } from './article-source.mjs';

/** The app's version for the manifest: the desktop shell says; a browser build has none to give. */
async function appInfo() {
  if (inDesktop()) {
    try { return { version: String(await window.__TAURI_INTERNALS__.invoke('plugin:app|version')), shell: 'desktop' }; } catch {}
  }
  return { version: '', shell: 'browser' };
}

const LOCAL_DB = 'lykos-project';
/** The local project as stored, read without opening it. */
export function readLocalProject() {
  return new Promise(resolve => {
    try {
      const r = indexedDB.open(LOCAL_DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('state');
      r.onerror = () => resolve(null);
      r.onsuccess = () => {
        try {
          const t = r.result.transaction('state', 'readonly'), q = t.objectStore('state').get('project');
          q.onsuccess = () => { resolve(q.result || null); r.result.close(); };
          q.onerror = () => { resolve(null); r.result.close(); };
        } catch { resolve(null); r.result.close(); }
      };
    } catch { resolve(null); }
  });
}

/** Read the version pinned by the project, or its own verified reference for older records. */
async function storedCopy(key, hash, owner) {
  const expectedHash = hash || (await getFileReference(key, { owner }))?.hash;
  return expectedHash ? getFile(key, { owner, expectedHash }) : null;
}

async function filesFor(state, { owner, readRel = null, readLinked = null }) {
  const files = new Map();
  const omitted = new Set();
  const add = (key, data, type, expectedHash) => files.set(key, { key, data, type: type || data.type || '', expectedHash });
  async function fromFolder(rel, hash) {
    if (!rel || !readRel) return null;
    if (!relPath(rel)) throw new Error('The project names a file outside its folder');
    const data = await readRel(rel).catch(() => null);
    if (data && hash && await sha256(data) !== hash) throw new Error(`The file at ${rel} differs from its recorded version`);
    return data;
  }
  async function history(versions, type) {
    for (const v of versions || []) {
      if (!v.hash) continue;
      const key = 'sha256:' + v.hash;
      if (files.has(key)) continue;
      const data = await getFile(key) || await fromFolder(v.rel, v.hash);
      if (data) add(key, data, type, v.hash);
      else omitted.add(`Earlier version of ${v.name || 'attachment'} (${v.hash.slice(0, 12)})`);
    }
  }
  for (const p of state.papers || []) {
    await history(p.pdfVersions, 'application/pdf');
    if (!p.pdf) continue;
    let data = await fromFolder(p.pdfRel, p.pdfHash);
    if (!data) data = await storedCopy(p.id, p.pdfHash, owner);
    if (!data && readLinked) data = await readLinked(p.id).catch(() => null);
    if (data) add(p.id, data, 'application/pdf', p.pdfHash);
    else omitted.add(p.pdfName || p.pdfRel || p.title || p.id);
  }
  const manuscriptVersions = new Map();
  for (const { key, record } of manuscriptFiles(state)) {
    await history(record.fileVersions, record.type);
    const version = record.fileHash || (await getFileReference(key, { owner }))?.hash;
    if (version && manuscriptVersions.get(key)?.has(version)) continue;
    const data = version && await getFile(key, { owner, expectedHash: version });
    if (!data) { omitted.add(record.name || key); continue; }
    if (!manuscriptVersions.has(key)) manuscriptVersions.set(key, new Set());
    manuscriptVersions.get(key).add(version);
    add(files.has(key) ? 'sha256:' + version : key, data, data.type, version);
  }
  for (const row of state.caseReport?.imaging || []) {
    for (const f of row.files || []) {
      if (!f.id) continue;
      const blob = await storedCopy(f.id, f.fileHash, owner);
      if (blob) add(f.id, blob, blob.type, f.fileHash);
      else omitted.add(f.name || f.id);
    }
  }
  const manuscript = state.externalOutputs?.manuscript;
  const docs = new Set([manuscript?.file, ...(manuscript?.files || []).map(f => f.file)]);
  for (const rel of docs) {
    if (typeof rel !== 'string' || !/\.docx$/i.test(rel)) continue;
    const key = keptId(rel), data = await fromFolder(rel) || await storedCopy(key, null, owner);
    if (data) add(key, data, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    else omitted.add(rel);
  }
  for (const search of state.searches || []) {
    const raw = search.raw;
    if (!raw || !['store', 'folder'].includes(raw.kept)) continue;
    const key = raw.key || 'raw-import:' + raw.sha256;
    if (files.has(key)) continue;
    if (raw.kept === 'folder') {
      const data = await fromFolder(raw.rel, raw.sha256);
      if (data) add(key, await gzipText(data), 'application/gzip');
    } else {
      let blob = await storedCopy(key, null, owner);
      if (!blob && key === 'raw-import:' + raw.sha256) {
        // Earlier versions kept raw imports by a global key derived from the uncompressed source.
        blob = await getFile(key, { owner, migrateLegacy: false });
        if (blob) {
          const { gunzipBytes } = await import('./side-gz.mjs');
          if (await sha256(await gunzipBytes(new Uint8Array(await blob.arrayBuffer()))) !== raw.sha256)
            throw new Error(`The original import ${raw.name || key} differs from its recorded version`);
        }
      }
      if (blob) add(key, blob);
    }
    if (!files.has(key)) omitted.add(raw.name || key);
  }
  for (const hash of websiteSnapshotHashes(state.papers || [])) {
    const data = await websiteSnapshotBytes(hash, readRel);
    if (!data) throw new Error('The saved website article is unavailable to back up');
    add('sha256:' + hash, data, 'application/json');
  }
  return { files: [...files.values()], omitted: [...omitted] };
}

async function write(state, extra, sidecars = []) {
  const { files, omitted } = await filesFor(state, extra);
  const { blob, manifest } = await buildBackup({ state, files, sidecars, omitted, app: await appInfo() });
  const name = backupName(state.project?.name || state.paper?.title);
  const saved = await saveFile(blob, name, 'application/zip');
  if (saved != null && saved !== false && !inDesktop()) (await import('./browser-backups.mjs')).noteExport(extra.id);
  return { saved: saved != null && saved !== false, name, files: files.length, sidecars: sidecars.length, skipped: omitted.length, omitted, bytes: blob.size, manifest };
}

/** Backs up the open project; answers what was written. */
export async function backupOpenProject() {
  const id = projects.currentId(), owner = recoveryOwner();
  await persist();
  if (saveError()) throw new Error(`Save the project first: ${saveError()}`);
  { const ready = whenReady(); if (ready) await ready; }   // a backup holds the late abstracts and the whole screening log (lib/late-abstracts.mjs)
  { const whole = whenWhole(); if (whole) await whole; }   // and every section a folder's open left on disk (store.mjs need)
  const state = await inlineFigures(exportableState(get()));
  const folder = projects.activeFolder();
  if (owner !== recoveryOwner() || id !== projects.currentId()) throw new Error('The project changed while the backup was being prepared');
  return write(state, { id, owner, readRel: folder ? rel => folder.read(rel) : null,
    readLinked: folder ? null : async paperId => owner === recoveryOwner() ? getBytes(paperId) : null }, await sidecarTexts({ folder, owner }));
}

/**
 * Backs up a listed project without opening it: one in the app's storage, the
 * local project, or (in the desktop app) a folder by its path. A browser
 * folder needs its permission granted by opening it.
 */
export async function backupListedProject(id) {
  if (id === projects.currentId() && !projects.isNone()) return backupOpenProject();
  const entry = projects.switchList().find(p => p.id === id);
  if (!entry) throw new Error('That project is not in the list');
  if (entry.kind === 'app' || entry.kind === 'local') {
    const data = entry.kind === 'app' ? await projects.readAppProject(id) : await readLocalProject();
    if (!data) throw new Error('That project is no longer stored here');
    const channel = entry.kind === 'app' ? projects.appBackend(id).channel : 'lykos-project';
    const state = await inlineFigures(exportableState(data), idbFigureStore(channel));
    return write(state, { id, owner: channel }, await sidecarTexts({ folder: null, owner: channel }));
  }
  if (entry.kind === 'path' && inDesktop()) {
    await allowFoldersNative([entry.path]).catch(() => {});
    const f = folderAtPath(entry.path);
    const b = projects.folderBackend(f, id);
    const data = await b.read();
    if (!data) throw new Error('That folder holds no project file');
    const state = await inlineFigures(exportableState(data), cacheFigureStore(f, () => data?.researchLedger?.projectId));
    return write(state, { id, owner: b.channel, readRel: rel => f.read(rel) }, await sidecarTexts({ folder: f, owner: b.channel }));
  }
  throw new Error('Open this project to back it up');
}

/** Restore into an independent owner. Only publish the project after its files and sidecars are durable. */
export async function restoreBackupFile(file) {
  const { manifest, state, files, sidecars } = await readAnyBackup(file);
  const data = normalizeProject(portableState(state), { source: 'The backup' });
  delete data.saveToken;
  const hashes = new Map((manifest.entries || []).filter(e => e.kind === 'file').map(e => [e.key, e.sha256.toLowerCase()]));
  function verify(key, expected) {
    const hash = hashes.get(key);
    if (hash && expected && expected !== hash) throw new Error(`The archived file ${key} differs from the project's recorded version`);
    return hash;
  }
  for (const { key } of files) if (key.startsWith('sha256:')) verify(key, key.slice(7));
  const omitted = new Set(Array.isArray(manifest.omitted) ? manifest.omitted.filter(s => typeof s === 'string') : []);
  for (const p of data.papers) {
    const hash = verify(p.id, p.pdfHash);
    if (hash) {
      p.pdf = true; p.pdfHash = hash; p.pdfAsset = 'sha256:' + hash; p.pdfMode = 'copy';
      delete p.pdfRel;
      syncArticle(p);
    } else if (manifest.entries && p.pdf) {
      omitted.add(p.pdfName || p.pdfRel || p.title || p.id);
      p.pdf = null;
      delete p.pdfRel; delete p.pdfMode;
    }
  }
  for (const { key, record } of manuscriptFiles(data)) {
    // A manuscript revision can pin a different image version under the same logical ID.
    if (record.fileHash && hashes.has('sha256:' + record.fileHash)) continue;
    const hash = verify(key, record.fileHash);
    if (hash) {
      record.fileHash = hash;
      if (key.startsWith('asset-')) record.assetRef = 'sha256:' + hash;
    }
  }
  for (const search of data.searches || []) {
    const raw = search.raw;
    if (raw?.kept === 'folder' && hashes.has('raw-import:' + raw.sha256)) {
      raw.kept = 'store'; raw.key = 'raw-import:' + raw.sha256; delete raw.rel;
    }
  }
  const base = String(manifest.project?.name || data.project?.name || data.paper?.title || 'Restored project').trim();
  const name = `${base} (restored ${isoDay()})`.slice(0, 160);
  data.project = { ...(data.project || {}), name };
  let figureDocs;
  const id = await projects.addAppProject(data, name, async owner => {
    for (const f of files) {
      if (f.key.startsWith('sha256:')) await putDocumentContent(f.bytes, { type: f.type || 'application/octet-stream' });
      else await putFile(f.key, new Blob([f.bytes], { type: f.type || 'application/octet-stream' }), { owner });
    }
    figureDocs = await restoreSidecars(sidecars, owner);
  });
  return { id, name, files: files.length, kept: 0, omitted: [...omitted], manifest, sidecars: figureDocs.names, decisions: figureDocs.decisions };
}

/**
 * A `.lykos.zip` through readBackup, or a folder's daily copy (`.lykos/backups/project-<day>.json`, or `.json.gz` since this
 * version; a `.ref.json` is refused with where its state is): the project alone, with no stored files. A gzip that does not inflate, or a copy that is not a project, is refused
 * with the reason, never read as an empty project.
 */
async function readAnyBackup(file) {
  const bytes = file instanceof Uint8Array ? file : file instanceof ArrayBuffer ? new Uint8Array(file) : new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readBackup(bytes);
  let state;
  try { state = JSON.parse(await textOf(bytes)); }
  catch (err) { throw new Error(`This file cannot be restored: ${/compressed/.test(err?.message) ? err.message : 'it is neither a Lykos backup nor a project copy'}`); }
  // a daily copy or a copy before a change in a folder with a history names its state in the history (`project-<day>.ref.json`, F4 of
  // docs/Lykos_Storage_Design_2026-11.md; a daily copy names a commit, lib/backup-ref.mjs): it holds no project of its own, and is read
  // only with its folder (tools/backup-refs.mjs --whole makes it whole again)
  if (state?.kind === 'lykos-backup-ref') {
    const commit = typeof state.commit === 'string' && /^[0-9a-f]{6,64}$/.test(state.commit) ? state.commit.slice(0, 10) : '';
    throw new Error(commit ? `This copy is kept in its project's history as commit ${commit}: open the project folder and restore that commit from History`
      : 'This copy is kept in its project\'s history: open the project folder and restore that day from History');
  }
  assertProject(state, { source: 'This copy' });
  return { manifest: { project: { name: state.project?.name || state.paper?.title || '', records: (state.papers || []).length } }, state, files: [], sidecars: [] };
}

/** Asks for a backup file; answers the File or null. */
export function pickBackupFile() {
  return new Promise(resolve => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = `.zip,${BACKUP_SUFFIX},.json,.gz`; i.hidden = true;
    document.body.append(i);
    i.addEventListener('cancel', () => { i.remove(); resolve(null); }, { once: true });
    i.onchange = () => { const f = i.files?.[0] || null; i.remove(); resolve(f); };
    i.click();
  });
}

/** One line for the status bar or a dialog, from backupOpenProject's answer. */
export const backupReport = r => !r.saved ? 'Backup not saved'
  : `Backed up to ${r.name} with ${r.files} ${r.files === 1 ? 'file' : 'files'}${r.skipped ? `. Unavailable (${r.skipped}): ${r.omitted.slice(0, 3).join(', ')}${r.skipped > 3 ? '…' : ''}` : ''}`;
