// The proof checker's totals over Patient data for the open project (lib/patient-proof.mjs), for every page that scores or names them:
// Overview, Submission readiness wherever it is computed (the assistant, Submission › Files). The state is read from the folder once
// (lib/proof-state.mjs, imported on first use so no caller pulls it into the startup graph); until it is read, and in a folder with no
// patient check, the answer is null. `then` runs when the state arrives or changes.
import { projectPatientProofTotals, totalsLine } from './patient-proof.mjs';
import { lib_cells$patientCountOf as patientCountOf } from "../boot.mjs";

let mod = null, loading = null, memo = { st: null, s: null, value: null };
const waiting = new Set();

/** { cells, checked, byStatus, studies, line } for the project `s`, or null. */
export function patientProofNow(s, then = null) {
  if (!patientCountOf(s)) return null;
  if (!mod) {
    if (then) waiting.add(then);
    loading ??= import('./proof-state.mjs').then(m => { mod = m; const fns = [...waiting]; waiting.clear(); for (const f of fns) { try { f(); } catch { /* a closed page */ } } }, () => {});
    return null;
  }
  const st = mod.proofState(then);
  if (!st?.patients) return null;
  if (memo.st !== st || memo.s !== s) {
    // the same count as Extraction's Progress (the reported text included, a row's name, year and case left out)
    const t = projectPatientProofTotals(st, s);
    memo = { st, s, value: t && { ...t, line: totalsLine(t) } };
  }
  return memo.value;
}

/** The totals' open count (in error, the paper differs, not proven, changed since the check): what readiness weighs. */
export const patientProofOpen = t => (t ? ['unproven', 'conflict', 'error', 'changed'].reduce((n, k) => n + (t.byStatus[k] || 0), 0) : 0);
