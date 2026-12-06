// What a study holds, read for its panel (plan §2, "A study in Details"): its extracted values by group, its risk-of-bias judgements, its
// files and where it is used. Pure over the state; the panel draws each part only when it is opened (lib/study.mjs).
import { studyCells } from './record-index.mjs';
import { lib_cells$addressOf as addressOf, lib_cells$valueOf as valueOf } from "../boot.mjs";
import { templateById, columnsOf } from './templates.mjs';
import { lib_arms$splitCellId as splitCellId } from "../boot.mjs";
import { lib_outcome_ids$splitEntry as splitEntry } from "../boot.mjs";
import { instrumentFor } from './study-instrument.mjs';
import { lib_rob_review$effectiveAnswers as effectiveAnswers, lib_rob_review$STUDY as STUDY, lib_rob_review$OVERALL as OVERALL } from "../boot.mjs";
import { lib_outcomes$outcomes as outcomes } from "../boot.mjs";

// a value as valueOf gives it
const textOf = v => (v == null ? '' : v.availability === 'not_found' && v.reported == null ? 'NR' : String(v.reported ?? v.value ?? ''));

/**
 * The study's extracted values by group: [{ group, rows: [{ key, field, label, text, ref, reported, unit, type }] }]. A value sits in the table that holds it (the
 * project's tables by name) or, for a measure of an outcome, under that outcome; `field` is the cell's column as Extraction names it.
 */
export function studyValues(st, p) {
  const refs = new Map(), cells = studyCells(st, p.id).map(r => { const k = addressOf(r); refs.set(k, r); return [k, valueOf(st, r)]; }), cols = new Map(), groups = new Map(), byKey = new Map(cells);
  const colsOf = t => { if (!cols.has(t)) cols.set(t, columnsOf(t, st)); return cols.get(t); };
  for (const [key, v] of cells) {
    const field = key.slice(p.id.length + 1), dot = field.indexOf('.');
    const tpl = dot > 0 && templateById(field.slice(0, dot), st) ? field.slice(0, dot) : 'default', id = tpl === 'default' ? field : field.slice(dot + 1);
    const { columnId, arm: armOf } = splitCellId(id), { column, entry } = splitEntry(columnId);
    // an imported table's columns carry its id ("t_x.female"), the value's field names it once
    const is = x => c => c.id === x || c.id === `${tpl}.${x}`;
    const col = colsOf(tpl).find(is(id)) || colsOf(tpl).find(is(columnId)) || (entry ? colsOf(tpl).find(is(column)) : null);
    const arm = !colsOf(tpl).some(is(id)) && armOf;
    // an outcome entry's statistic says what it measures: "End n, HAM-D17, 12 weeks", not its key (owner, 15 Nov 2026)
    const about = entry && !/^out_(instrument|time)$/.test(column) ? ['instrument', 'time'].map(k => textOf(byKey.get(`${p.id}:${tpl === 'default' ? '' : `${tpl}.`}out_${k}~${entry}`))).filter(t => t && t !== 'NR') : [];
    const group = col?.outcome ? outcomes(st).find(o => o.id === col.outcome)?.name || 'Outcomes' : col?.analysis || entry ? 'Outcomes' : templateById(tpl, st)?.name || 'Study data';
    if (!groups.has(group)) groups.set(group, []);
    // `ref` the cell, `reported` the value as the proof checker reads it, `unit` its column's (5 Dec 2026, Başar: the study page shows units)
    groups.get(group).push({ key, field, label: `${[spokenLabel(col?.label || (entry ? column : id)), ...about].join(', ')}${arm ? ` (${arm.replace('arm', 'arm ')})` : ''}`, text: textOf(v),
      ref: refs.get(key), reported: v?.reported ?? null, unit: col?.unit || '', type: col?.type || '' });
  }
  return [...groups].map(([group, rows]) => ({ group, rows }));
}

/** A column named by its id ("sham_phase_weeks", "out_end_n") reads as words: "Sham phase weeks", "End n"; any other label as written. */
export const spokenLabel = label => { const t = String(label ?? ''); return /^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(t) ? t.replace(/^out_/, '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : t; };

/** The study's risk-of-bias judgements: { tool, overall, rows: [{ id, label, level }] }, a domain not judged with an empty level; null without any. */
export function studyRob(st, p) {
  const tool = instrumentFor(st, p.id), a = effectiveAnswers(st, p.id, tool.id, STUDY).answers || {};
  const rows = tool.domains.map(d => ({ id: d.id, label: d.label || d.name || d.id, level: a[d.id] || '' }));
  return rows.some(r => r.level) ? { tool: tool.name, overall: a[OVERALL] || '', rows } : null;
}
