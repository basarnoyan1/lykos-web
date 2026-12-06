// The Papers hub (Lykos v1 interface plan, accepted by Başar 5 Dec 2026: "in the summary of the studies list maybe see the appraisal result
// etc in brief as it is a hub"): one row per included study with each stage's result as a typed value, so the list sorts and filters by
// them. Pure over the state and the proof checker's state; Library draws it as a results table (lib/data-table.mjs).
import { studyValues } from './study-evidence-rows.mjs';
import { lib_cells$patientReports as patientReports } from "../boot.mjs";
import { store$sectionLoaded as sectionLoaded } from "../boot.mjs";
import { instrumentFor } from './study-instrument.mjs';
import { lib_rob_review$effectiveAnswers as effectiveAnswers, lib_rob_review$STUDY as STUDY, lib_rob_review$OVERALL as OVERALL } from "../boot.mjs";
import { itemsMet, gradeBy, isChecklist } from './appraisal-summary.mjs';
import { lib_appraisal_custom$scoreMark as scoreMark } from "../boot.mjs";
import { cellProof } from './proof-state.mjs';

const filled = t => t != null && String(t).trim() !== '';
const named = (rows, re) => rows.find(r => re.test(String(r.label || '').trim()))?.text || '';

/**
 * A study's row of the hub: { design, country, patients (null while the patient section is not read), filled, fields, proven (null without
 * a proof state), rob ('' when not appraised), robTool, pdf }. `filled` counts the study's values in its first table that hold anything,
 * `fields` that table's values; `proven` those the checker proved.
 */
export function hubRow(st, p, proofState = null) {
  const groups = studyValues(st, p), rows = groups[0]?.rows || [];
  const all = groups.flatMap(g => g.rows);
  const tool = instrumentFor(st, p.id), a = effectiveAnswers(st, p.id, tool.id, STUDY).answers || {};
  const judged = tool.domains.some(d => a[d.id]);
  const rob = !judged ? '' : isChecklist(tool) ? gradeBy(itemsMet(a, tool).pct, st.appraisalRule) || '' : a[OVERALL] || scoreMark(tool, a) || '';
  let proven = null;
  if (proofState) { proven = 0; for (const r of all) if (cellProof(proofState, st, p.id, r.field, r.reported ?? r.text)?.key === 'proven') proven++; }
  return {
    design: named(all, /^(study )?design$/i), country: named(all, /^country$/i),
    patients: sectionLoaded('participants') ? patientReports(st, { study: p.id }).length : null,
    filled: rows.filter(r => filled(r.text)).length, fields: rows.length, proven, rob, robTool: judged ? tool.name : '',
    pdf: !!(p.pdf || p.pdfRel),
  };
}
