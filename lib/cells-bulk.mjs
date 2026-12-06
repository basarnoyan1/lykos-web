// Bulk writes of a project's cells for a table read from a file (row 89, W1): part of the storage layer with lib/cells.mjs, loaded only
// when a table is imported, updated or followed so the start-up graph does not carry it. Was lib/value-import.mjs; the entries are
// written byte for byte as there. `incoming` is the interchange form an import builds (address → entry, lib/folder-init.mjs
// evidenceImport); an address is a cell's typed 'study:column[~outcome][@arm]' (docs/Cells_Module.md, "Addresses"), or a reference.
// A locked value is never replaced or removed by any of these.
import { lib_cells$keyOfRef as keyOfRef, lib_cells$cellAt as cellAt, lib_cells$stampedEntry as stampedEntry, lib_cells$loadAllProofs as loadAllProofs, lib_cells$ALL_PROOFS as ALL_PROOFS, lib_cells$valueMap as valueMap, lib_cells$setValueMap as setValueMap, lib_cells$cellEntry as cellEntry, lib_cells$putEntryAt as putEntryAt, lib_cells$valuesApart as valuesApart, lib_cells$levelsApart as levelsApart } from "../boot.mjs";

const keyOf = a => (typeof a === 'string' ? a : keyOfRef(a));
const lockedOf = values => Object.fromEntries(Object.entries(values || {}).filter(([, v]) => v?.locked));

/** The held cells but `drop`, then `incoming` over them, then every locked cell over both; a new section object. */
export function replaceCells(s, incoming, { drop = [] } = {}) {
  const gone = new Set(drop.map(keyOf));
  const held = valueMap(s), keep = Object.fromEntries(Object.entries(held || {}).filter(([k]) => !gone.has(k)));
  setValueMap(s, { ...keep, ...incoming, ...lockedOf(held) });
  return s;
}

/** Remove these cells (addresses or references); a locked one stays. A new section object. */
export function removeCells(s, cells) {
  const drop = new Set(cells.map(keyOf));
  setValueMap(s, Object.fromEntries(Object.entries(valueMap(s) || {}).filter(([k, v]) => !drop.has(k) || v?.locked)));
  return s;
}

/** One cell's entry as a file now gives it (lib/data-follow.mjs); a locked cell stays. A new section object. */
export function putCellUnlessLocked(s, cell, entry) {
  const k = keyOf(cell);
  if (s.values?.[k]?.locked) return s;
  putEntryAt(s, k, entry);
  return s;
}

/** Put `fields` over a held cell's entry when it is not locked (a file's newer evidence for a value it gives as before); a new section object. */
export function refreshCell(s, cell, fields) {
  const cur = cellEntry(s, keyOf(cell));
  return cur ? putCellUnlessLocked(s, cell, { ...cur, ...fields }) : s;
}

/**
 * Whether the cell's value came from a file import (its extractor 'import:…'). A summary read synchronously inside reducers
 * (lib/evidence-update.mjs goneStudies), so the storage of step 3 keeps it on the cell, not in the per-study proof store.
 */
export const importedCell = (s, cell) => /^import:/.test(String(s?.values?.[keyOf(cell)]?.extractor || ''));

/**
 * The incoming values (a table's newer file) that give a value as the project holds it take the held entry in their place, its checks,
 * notes and quotes kept, the newer file's cell added to its evidence and the replaced file's cell dropped. Answers how many (28 Oct 2026).
 */
export function keepUnchangedCells(s, incoming = {}, replacedFile = '') {
  const current = valueMap(s) || {};
  let n = 0;
  for (const [k, nv] of Object.entries(incoming)) {
    const old = current[k];
    if (!old || String(old.reported_value ?? '') !== String(nv?.reported_value ?? '')) continue;
    const fileEv = (nv.evidence || []).filter(e => e?.kind === 'file'), files = new Set(fileEv.map(e => e.path));
    incoming[k] = { ...old, evidence: [...fileEv, ...(old.evidence || []).filter(e => !(e?.kind === 'file' && (files.has(e.path) || e.path === replacedFile)))] };
    n++;
  }
  return n;
}

/**
 * The cells that differ between two states of a project, as change-file ops (lib/change-file.mjs): `remove_value` for a cell gone,
 * `put_value` carrying the entry as stored for a cell new or changed, in the order of the earlier state's cells, then the new ones.
 * Null when either state has no values section to compare, or the two keep their proofs in different layouts (the caller then diffs
 * the section whole); entries are compared and carried joined with their proofs. tools/lykos-import.mjs writeBack.
 */
export function cellChangeOps(before, after) {
  const plain = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!plain(before?.values) || !plain(after?.values)) return null;
  // a conversion between layouts (the proofs moved apart or back, the values by level or back) is a change of the stored rows themselves: diffed whole by the caller
  if (valuesApart(before) !== valuesApart(after) || levelsApart(before) !== levelsApart(after)) return null;
  const a = valueMap(before), b = valueMap(after), out = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[k]) === JSON.stringify(b[k])) continue;
    out.push(b[k] === undefined ? { op: 'remove_value', key: k } : { op: 'put_value', key: k, record: b[k] });
  }
  return out;
}

/**
 * The project's cells in the interchange form (address → entry as stored, proofs included), a new object in the stored order: the input of
 * a whole-table migration that works on that form (lib/folder-init.mjs migrateEvidenceArms, lib/arms.mjs splitJoinedArms), whose result is
 * put back with setValueMap. Proof fields come with the entries: in step 3 its callers load the studies first, as keepUnchangedCells'.
 */
export const cellsInterchange = s => Object.fromEntries(Object.entries(valueMap(s) || {}).map(([k, e]) => [k, e && Object.isFrozen(e) ? { ...e } : e]));

const cloned = v => (v == null ? v : structuredClone(v));
/**
 * Carry the cells of a project's earlier states into `to` (folder setup, lib/folder-init.mjs initFolder; row 89, W5), each with its whole
 * proof: every source's proofs are loaded first. `to` starts from the cells it holds, in their order, then each source's in turn. A cell is
 * read from its address (a study id may hold ':') and carried under `studyOf(study)`, skipped when `keep(study)` is false; its entry is
 * stamped from the new address (stampedEntry), so an outcome's or an arm's cell keeps its tail and the fields name it. An address that names
 * no cell (a column holding ':') is carried as it was, under its first ':'. A cell `to` already holds stays; when the source's reports
 * another value and `clash(source)` is true it counts as a clash. Answers { carried, clashes }.
 */
export async function carryCells(to, sources, { studyOf = id => id, keep = () => true, clash = () => true } = {}) {
  for (const src of sources) await loadAllProofs(src, ALL_PROOFS['app/src/lib/cells-bulk.mjs']);
  const held = { ...(valueMap(to) || {}) };
  let carried = 0, clashes = 0;
  for (const src of sources) for (const [k, v] of Object.entries(valueMap(src) || {})) {
    let r = null; try { r = cellAt(src, k, { create: true }); } catch { /* carried as it was */ }
    const study = studyOf(r ? r.study : v.paper_id || k.slice(0, k.indexOf(':')));
    if (!keep(study)) continue;
    const at = r && { ...r, study }, key = at ? keyOf(at) : `${study}:${v.field_id || k.slice(k.indexOf(':') + 1)}`;
    if (held[key]) { if (clash(src) && JSON.stringify(held[key].reported_value) !== JSON.stringify(v.reported_value)) clashes++; continue; }
    const e = { ...cloned(v), paper_id: study, ...(v.study_id ? { study_id: study } : {}) };
    held[key] = at ? stampedEntry(to, at, e) : e; carried++;
  }
  setValueMap(to, held);
  return { carried, clashes };
}
