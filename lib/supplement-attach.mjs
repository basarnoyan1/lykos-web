// Keep the file in the project and record its own hash. The file picker does
// not establish which of the article's pointers are in the selected bytes.
import { store$get as get, store$update as update, store$persist as persist, store$projectGeneration as projectGeneration, store$saveError as saveError } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { papersDir, ensureDir } from './project-folder.mjs';
import { lib_fsys$freeName as freeName, lib_fsys$join as join, lib_fsys$parentOf as parentOf, lib_fsys$validName as validName } from "../boot.mjs";
import { lib_text$baseName as baseName } from "../boot.mjs";
import { documentHash } from './files.mjs';
import { lib_file_provenance$articleHash as articleHash, lib_file_provenance$normalizeFiles as normalizeFiles, lib_file_provenance$recordFile as recordFile } from "../boot.mjs";
import { lib_app_settings$settingsOf as settingsOf } from "../boot.mjs";
import { lib_workflow$researchType as researchType } from "../boot.mjs";

export async function attachSupplement(id, file) {
  const folder = activeFolder(), generation = projectGeneration(), name = validName(file?.name);
  if (!folder) throw new Error('Open a folder project to attach a supplement');
  if (!name || !file.size) throw new Error('Choose a named file with content');
  const current = () => {
    const p = get().papers.find(p => p.id === id);
    if (activeFolder() !== folder || projectGeneration() !== generation || !p) throw new Error('The study or project changed');
    return p;
  };
  current();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const hash = await documentHash(bytes);
  if (!hash) throw new Error('Could not fingerprint the file');
  const paper = current(), files = normalizeFiles(paper.files) || [];
  if (hash === articleHash(paper) || files.some(f => f.role === 'article' && f.hash === hash)) throw new Error('This file is the study’s article');
  const duplicate = files.find(f => f.role === 'supplement' && f.hash === hash && f.path);
  if (duplicate && (await folder.stat(duplicate.path)).exists && await documentHash(await folder.read(duplicate.path)) === hash) {
    current();
    if (!await persist()) throw new Error(saveError() || 'The project could not be saved');
    return { path: duplicate.path, duplicate: true };
  }
  const dir = join(await papersDir(folder, researchType(get()).id), 'Supplements');
  await ensureDir(folder, dir);
  const path = await freeName(folder, join(dir, name));
  current();
  await folder.writeBytes(path, bytes);
  current();
  const by = settingsOf(get()).reviewerInitials;
  const fileModified = file.lastModified > 0 ? new Date(file.lastModified).toISOString() : '';
  update(s => {
    recordFile(s.papers.find(p => p.id === id), { role: 'supplement', path, hash, size: bytes.length, obtainedAt: new Date().toISOString(),
      from: { kind: 'manual' }, by, fileModified });
    return s;
  });
  if (!await persist()) throw new Error(`Kept ${name} in the folder. ${saveError() || 'The project could not be saved'}`);
  return { path, duplicate: false };
}

const nameKey = name => String(name || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const supplementName = /suppl|appendix|\betable|\bonline[ -]resource|\badditional[ -]file/i;

/** Read directory names only. Local candidates do not count as a study's attachments. */
export async function localSupplementCandidates(paper, folder) {
  const label = nameKey(paper?.label);
  if (!folder || label.length < 4) return [];
  const papers = get().papers;
  const held = new Set(papers.flatMap(p => [p.pdfRel, ...(normalizeFiles(p.files) || []).map(f => f.path)].filter(Boolean)));
  const root = await papersDir(folder, researchType(get()).id);
  const supplements = join(root, 'Supplements');
  const scopes = new Set([supplements, join(root, 'Companions')]);
  const rel = String(paper.pdfRel || '');
  const parts = rel.split('/');
  if (parts.length > 1 && parts.every(part => validName(part) === part)) scopes.add(parentOf(rel));
  const found = new Map();
  for (const scope of scopes) {
    if (!(await folder.stat(scope)).dir) continue;
    const namedForStudy = nameKey(baseName(scope)).includes(label);
    for (const entry of await folder.list(scope)) {
      if (entry.dir || validName(entry.name) !== entry.name) continue;
      const path = join(scope, entry.name);
      if (held.has(path)) continue;
      if (!namedForStudy && !nameKey(entry.name).includes(label)) continue;
      if (scope !== supplements && !supplementName.test(entry.name)) continue;
      found.set(path, { label: entry.name, path });
    }
  }
  return [...found.values()];
}
