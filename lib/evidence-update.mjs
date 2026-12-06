// A newer version of the evidence table brought into the project (the folder's v19 when the project holds v12): the same import as a project made
// from its folder (lib/folder-init.mjs evidenceImport: arms, the with-sources quotations, the column definitions, the table groups as collections),
// with two differences that matter once a table has been renumbered or a study excluded:
//
//   studies are matched to included records by the DOI the with-sources table gives, else by the study cell's "Surname year" against the record's
//   own label, never by the table's row number (a renumbered table would put one study's values on another);
//   only what the earlier file supplied is replaced (values imported from it); a value a person or the app added keeps its place, and a column the
//   table does not have (a derived field) stays in the table.
//
// Pure: the caller reads the files and writes the state.
import { evidenceImport, evidenceStudies, sourceCell, collectionsFromGroups } from './folder-init.mjs';
import { parseVersion } from './folder-map.mjs';
import { studyKey, paperKey } from './template-import.mjs';
import { lib_screen$isIncluded as isIncluded } from "../boot.mjs";
import { DEFAULTS } from './vcs.mjs';
import { replaceCells, removeCells, keepUnchangedCells, importedCell } from './cells-bulk.mjs';
import { lib_cells$cellsOf as cellsOf, lib_cells$cellAt as cellAt, lib_cells$valueOf as valueOf, lib_cells$isCellLocked as isCellLocked, lib_cells$addressOf as addressOf } from "../boot.mjs";

const baseOf = p => String(p).slice(String(p).lastIndexOf('/') + 1);
const dirOf = p => (String(p).includes('/') ? String(p).slice(0, String(p).lastIndexOf('/')) : '');
const archived = p => DEFAULTS.hashOnly.some(d => p.startsWith(d) || p.includes(`/${d}`));
const cleanDoi = d => String(d ?? '').trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '').replace(/^doi:\s*/, '').replace(/[.,;)\]]+$/, '');

/** The newest later version of a template's source file among `paths`: `{ path, version, current, sources }` or null. The original's folder is preferred. */
export function newerVersion(template, paths) {
  const src = template?.source?.file;
  if (!src) return null;
  const was = parseVersion(baseOf(src)), wasDir = dirOf(src);
  const hits = paths.filter(p => /\.xlsx$/i.test(p) && !archived(p) && !/with[ _-]?sources/i.test(p)).map(p => ({ path: p, ...parseVersion(baseOf(p)) }))
    .filter(x => x.stem === was.stem && Number(x.version) > Number(was.version || 0))
    .sort((a, b) => b.version - a.version || (dirOf(b.path) === wasDir) - (dirOf(a.path) === wasDir));
  if (!hits.length) return null;
  const top = hits[0];
  return { path: top.path, version: top.version, current: was.version || 0, sources: twinOf(top.path, paths) };
}

/** The with-sources twin of a table workbook among `paths` (`Table_v19_with_sources.xlsx` beside `Table_v19.xlsx`), or ''. */
export function twinOf(path, paths) {
  const { stem, version } = parseVersion(baseOf(path));
  return paths.find(p => dirOf(p) === dirOf(path) && /with[ _-]?sources/i.test(p) && (({ stem: s, version: v }) => s === stem && String(v) === String(version))(parseVersion(baseOf(p).replace(/[ _-]?with[ _-]?sources/i, '')))) || '';
}

/** Only the row identities used to match a workbook. They can be cached by the exact bytes of the two workbooks. */
export function evidenceIdentities(workbook, sources) {
  const table = workbook.sheets.find(x => evidenceStudies(x.rows).studies.length) || workbook.sheets[0];
  const ev = evidenceStudies(table.rows), col = ev.header.findIndex(h => /^study$/i.test(String(h).trim()));
  const src = sources?.sheets.find(s => /with sources/i.test(s.name));
  const srcRows = new Map(src ? evidenceStudies(src.rows).studies.map(s => [s.id, s.rows[0]]) : []);
  const rows = ev.studies.map(st => {
    const row = srcRows.get(st.id);
    const doi = row == null ? '' : cleanDoi(sourceCell(src.rows[row][1])?.doi);
    return [st.id, doi, col < 0 ? '' : studyKey(table.rows[st.rows[0]]?.[col])];
  });
  return { table, rows };
}

/** Match against the studies that are included now. A DOI takes precedence over a unique study label. */
export function matchEvidenceRows(s, rows) {
  const included = (s.papers || []).filter(p => isIncluded(s, p.id));
  const byDoi = new Map(included.filter(p => p.doi).map(p => [cleanDoi(p.doi), p.id]));
  const byKey = new Map(); for (const p of included) { const k = paperKey(p); if (k) byKey.set(k, byKey.has(k) ? null : p.id); }
  const labels = new Map(rows.map(([no, , label]) => [String(Number(no)), label]));
  const matched = new Map(), unmatched = [];
  for (const [no, doi] of rows) {
    const key = String(Number(no));
    if (!matched.has(key)) matched.set(key, (doi && byDoi.get(doi)) || byKey.get(labels.get(key)) || null);
    if (!matched.get(key)) unmatched.push(no);
  }
  return { matched, unmatched };
}

/**
 * The update: `{ template, values, collections, report, matched: Map(no → paperId) }` from the newer workbook (and its with-sources twin and table
 * groups when given). `report.unmatched` lists the table's study numbers no included record matched.
 */
export function evidenceUpdate(s, { path, workbook, sources = null, sourcesPath = '', groups = null, groupsPath = '', at = new Date().toISOString(), file = {} }) {
  const { table, rows } = evidenceIdentities(workbook, sources), { matched } = matchEvidenceRows(s, rows);
  const paperOf = no => {
    const key = String(Number(no));
    if (!matched.has(key)) matched.set(key, null);
    return matched.get(key);
  };
  const out = evidenceImport({ path, workbook: { sheets: [table, ...workbook.sheets.filter(x => x !== table)] }, sheet: table.name, sourcesPath, sources, paperOf, groups, groupsPath,
    version: parseVersion(baseOf(path)).version, at, existingValues: {}, file });
  return { ...out, collections: collectionsFromGroups(groups, no => paperOf(no)), matched };
}

// the table a cell's column belongs to: `<table>.<column>`; an outcome's statistic (`~…`) is a cell of its column as the key split read it
const inTablesOf = tids => r => tids.some(t => r.column.startsWith(`${t}.`));

/**
 * The studies the table has no row for: the value keys a file supplied in the columns of templates `tids` (arm cells included) for a paper not in
 * `rows`, and those papers. `rows` is null when a row of the table matched no record: then which study a row stands for is unknown and nothing is
 * counted as gone. A locked value stays.
 */
export function goneStudies(s, tids, rows) {
  const keys = [], papers = new Set();
  if (!rows) return { keys, papers };
  const inTables = inTablesOf(tids);
  for (const r of cellsOf(s)) {
    if (!inTables(r) || rows.has(r.study) || !importedCell(s, r) || isCellLocked(s, r)) continue;
    keys.push(addressOf(r)); papers.add(r.study);
  }
  return { keys, papers };
}

/** The records a table's rows stand for (`matched` of evidenceUpdate), or null when a row matched none. */
export const rowStudies = upd => (upd.report?.unmatched?.length ? null : new Set([...upd.matched.values()].filter(Boolean)));

/** Removes the values of the studies a table no longer has (goneStudies), and their arm lists on the template. Answers `{ values, studies }`. */
export function dropGoneStudies(st, templateId, rows) {
  const gone = goneStudies(st, [templateId], rows);
  if (!gone.keys.length) return { values: 0, studies: 0 };
  removeCells(st, gone.keys);
  st.templates = (st.templates || []).map(t => (t.id === templateId && t.arms && [...gone.papers].some(p => t.arms[p])
    ? { ...t, arms: Object.fromEntries(Object.entries(t.arms).filter(([p]) => !gone.papers.has(p))) } : t));
  return { values: gone.keys.length, studies: gone.papers.size };
}

/**
 * Writes the update over the table it replaces (`replaces`, a template id): the earlier file's imported values go, the new ones come in, the
 * template's rules and any column the new table lacks are kept, and the table groups' collections replace those of the same name. A study the
 * newer table has no row for (excluded since, or merged) loses every value a file gave it in the table, arm cells included, so it is not left as a
 * row of old values. Answers `{ removed, added, keptColumns, goneStudies }` (goneStudies: how many studies' values went for that reason).
 */
export function applyEvidenceUpdate(st, upd, { replaces }) {
  const prior = (st.templates || []).find(t => t.id === replaces), tids = new Set([replaces, upd.template.id]);
  const inTables = inTablesOf([...tids]);
  const fromFile = r => valueOf(st, r).origin === 'imported' && importedCell(st, r);
  // 28 Oct 2026: a study the review excluded keeps its values (the table no longer shows it, lib/evidence-export.mjs, but nothing is deleted:
  // the Spine review's update would have removed the values of the 12 studies its final rule excluded); a merged or unknown study still goes
  const excluded = id => (st.fulltext?.[id] || st.screening?.[id])?.decision === 'exclude';
  const goneAll = goneStudies(st, [...tids], rowStudies(upd));
  const drop = new Set(goneAll.keys.filter(k => !excluded(cellAt(st, k).study)));
  const gone = { keys: [...drop], papers: new Set([...goneAll.papers].filter(p => !excluded(p))) };
  const dropped = [], valued = new Set();   // the columns that hold a value after the update, read once, not once per column
  for (const r of cellsOf(st)) {
    if (drop.has(addressOf(r)) || (inTables(r) && fromFile(r) && !isCellLocked(st, r) && !excluded(r.study))) { dropped.push(r); continue; }
    valued.add(r.outcome ? `${r.column}~${r.outcome}` : r.column);   // an outcome's statistic counted under `<column>~<outcome>`, as before
  }
  const removed = dropped.length;
  // a value the newer file gives as it was keeps its record (its checks, notes and evidence), only its cell in the new file added to the
  // evidence: before, every value was replaced by a fresh one and the value checks of the round were lost (lib/cells-bulk.mjs keepUnchangedCells)
  const kept = keepUnchangedCells(st, upd.values, prior?.source?.file);
  const has = new Set(upd.template.columns.flatMap(c => [c.id, c.label]));
  const keptCols = (prior?.columns || []).filter(c => !has.has(c.id) && !has.has(c.label) && valued.has(c.id));
  const template = { ...upd.template, columns: [...upd.template.columns, ...keptCols], ...(prior?.rules ? { rules: prior.rules } : {}) };
  replaceCells(st, upd.values, { drop: dropped });
  st.templates = [...(st.templates || []).filter(t => !tids.has(t.id)), template];
  // the table groups' collections are the groups file's, as a whole: one the new file no longer has (v12's Table 5) goes with the others
  if (upd.collections?.length) st.collections = [...(st.collections || []).filter(c => !String(c.id).startsWith('c-table-') && !upd.collections.some(t => t.name === c.name && !c.parent)), ...upd.collections];
  return { removed, added: Object.keys(upd.values).length, keptColumns: keptCols.map(c => c.label), goneStudies: gone.papers.size, unchanged: kept,
    excludedKept: [...goneAll.papers].filter(excluded).length };
}

/**
 * Extraction › Update from a newer version, before the question: the table's newer source workbook in `folder` (with its sources twin and
 * the newest table groups file), read and counted on a copy of `s`. Answers { next, upd, trial, groupsPath } or { error } (the view's
 * message). The view asks, then applies `upd` (applyEvidenceUpdate) and adopts the file; tools/lykos-import.mjs evidence-update does the same.
 */
export async function planEvidenceUpdate(folder, s, templateId, { files = null, readXlsx } = {}) {
  const template = (s.templates || []).find(t => t.id === templateId), base = p => String(p).slice(String(p).lastIndexOf('/') + 1);
  if (!template?.source?.file) return { error: 'This table was not read from a file' };
  const list = files || [], paths = list.map(f => f.path);
  const next = newerVersion(template, paths);
  if (!next) return { error: `No newer version of ${base(template.source.file)} in the folder` };
  const groupsPath = list.filter(f => /(^|\/)table[ _-]?groups\.json$/i.test(f.path)).sort((a, b) => b.mtime - a.mtime)[0]?.path || '';
  let upd;
  try {
    const book = await readXlsx(await folder.read(next.path)), sources = next.sources ? await readXlsx(await folder.read(next.sources)) : null;
    const groups = groupsPath ? JSON.parse(new TextDecoder().decode(await folder.read(groupsPath))) : null;
    upd = evidenceUpdate(s, { path: next.path, workbook: book, sources, sourcesPath: next.sources, groups, groupsPath, file: await folder.stat(next.path) });
  } catch (err) { return { error: `${base(next.path)} could not be read: ${String(err.message || err).slice(0, 120)}` }; }
  const trial = applyEvidenceUpdate(structuredClone(s), upd, { replaces: templateId });   // counted on a copy, so the question says what will happen
  return { template, next, upd, trial, groupsPath };
}
