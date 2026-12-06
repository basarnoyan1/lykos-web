// The cells a row of the change syntheses read (work queue row 84 (b), plan §2 "A row in Details"): a pooled row of the `syntheses` or
// `effects` source names only its own pool's cells, not every value its trials bring to any synthesis. The facts keep each row's units
// (lib/change-tables.mjs unitsOf: trial, outcome slot, arm(s), arm level); they become cells here, from the change rows' source_keys, the
// arm's own fields and the study-level fields the models read (lib/verification-lists.mjs synthesisValueKeys, the review's definition of
// the values entering a synthesis). Made once per set of inputs, and a row's cells only when a query keeps that row.
import { changeInputs } from './change-records.mjs';
import { includedStudyIdsByName } from './change-synthesis.mjs';
import { synthesisValueKeys } from './verification-lists.mjs';
import { lib_cells$cellAt as cellAt, lib_cells$addressOf as addressOf } from "../boot.mjs";

const SEP = '\u0001';
const indexes = new WeakMap();
/** The arms by trial and the synthesis's study-level and arm-level cells by record id, for one set of inputs. */
function indexOf(s, inputs) {
  let x = indexes.get(inputs);
  if (x) return x;
  const byTrial = new Map(), seen = new Set();
  for (const a of [...(inputs.rows?.arms || []), ...(inputs.allRows?.arms || [])]) {
    const k = `${a.trial}${SEP}${a.outcome_slot}${SEP}${a.arm}`;
    if (a.trial == null || seen.has(k)) continue;
    seen.add(k);
    if (!byTrial.has(a.trial)) byTrial.set(a.trial, []);
    byTrial.get(a.trial).push(a);
  }
  // a cell's field after the record id: "~oN" marks an outcome's cell, a trailing "@arm" an arm's
  const study = new Map(), arm = new Map(), vk = synthesisValueKeys(s);
  for (const k of vk.keys) {
    // the keys are held cells (synthesisValueKeys keeps only those with a value): the study and the address after it by lib/cells.mjs cellAt
    const r = cellAt(s, k);
    if (!r) continue;
    const pid = r.study, f = addressOf(r).slice(pid.length + 1);
    if (/~o\d+/.test(f)) continue;
    const at = /@([^@]+)$/.exec(f)?.[1];
    if (!at) { if (!study.has(pid)) study.set(pid, []); study.get(pid).push(k); continue; }
    const id = `${pid}@${at}`;
    if (!arm.has(id)) arm.set(id, []);
    arm.get(id).push(k);
  }
  // a trial with no change rows (an arm coded for adverse events only) by its included study's name
  indexes.set(inputs, (x = { byTrial, study, arm, named: includedStudyIdsByName(s, inputs.plan) }));
  return x;
}

/** The cells of `units` (one row's), sorted; null when the row named none (a judgement, or facts kept before units were). */
export function unitKeys(ix, units) {
  if (!units?.length) return null;
  const out = new Set(), pids = new Set();
  for (const u of units) {
    const [trial, slot, armText, level] = u.split(SEP), rows = ix.byTrial.get(trial) || [], arms = armText ? armText.split('+') : null;
    const pid = rows[0]?.paper_id || ix.named?.get(trial);
    if (!pid) continue;
    pids.add(pid);
    if (level) { for (const a of arms || []) for (const k of ix.arm.get(`${pid}@${a}`) || []) out.add(k); continue; }
    for (const b of rows) {
      if (slot && b.outcome_slot !== slot) continue;
      if (arms && !arms.includes(b.arm)) continue;
      for (const k of b.source_keys || []) out.add(k);
    }
  }
  for (const pid of pids) for (const k of ix.study.get(pid) || []) out.add(k);
  return [...out].sort();
}

/** Row index -> the cells that row of `table` (the printed `syntheses` or `effects` source) read, or null. */
export function changeKeysAt(s, table) {
  const inputs = changeInputs(s);
  if (!inputs || !Array.isArray(table?.units)) return () => null;
  let ix = null;
  return i => { const u = table.units[i]; if (!u?.length) return null; ix ||= indexOf(s, inputs); return unitKeys(ix, u); };
}
