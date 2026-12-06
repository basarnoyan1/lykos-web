// The decisions of a cell's Details panel (./extraction-details.mjs draws the panel): the foot bar is the human gate, Reject at the start,
// Edit and Accept at the end, the rest in its More, and `wireDecision` is what each of its buttons does.
import { lib_ui_actions$inspectorActions as inspectorActions } from "../boot.mjs";
import { lib_dialog$ask as ask, lib_dialog$askText as askText } from "../boot.mjs";
import { accept, reject, notReported } from '../lib/proposals.mjs';
import { store$get as get } from "../boot.mjs";
import { checkedStamp } from '../lib/progress.mjs';
// not checked against its source by a person (one typed by hand is the person's own)
const checkable = v => !!v && v.verification !== 'verified' && !/^manual/.test(String(v.extractor || ''));
import { lib_fields$setAnchoredValue as setAnchoredValue, lib_fields$cellNumber as cellNumber, lib_fields$amendValue as amendValue, lib_fields$checkValue as checkValue } from "../boot.mjs";
import { sdFrom } from '../lib/extraction-check.mjs';
import { lib_outcomes$splitField as splitField, lib_outcomes$fieldFor as fieldFor } from "../boot.mjs";
import { acceptedCount } from '../lib/analysis-inputs.mjs';
import { lib_cells$cellAt as cellAt, lib_cells$proofOf as proofOf, lib_cells$loadProofs as loadProofs, lib_cells$valueOf as valueOf } from "../boot.mjs";

// the evidence the cell holds now, kept when a value is derived or corrected by hand
async function heldEvidence(paperId, columnId) {
  const st = get(), r = cellAt(st, `${paperId}:${columnId}`);
  if (!r) return [];
  await loadProofs(st, r.study);
  return proofOf(st, r)?.evidence ?? [];
}

/** The foot of a cell's panel, by what the cell holds: a proposal is decided, an accepted value edited, a locked one amended. */
export function evidenceFoot({ proposal, value, sd = false, pdf = false }) {
  const open = { id: 'ev-open', label: 'Open PDF', disabled: !pdf };
  const derive = sd ? [{ id: 'ev-sd', label: 'Derive SD' }] : [];
  const spec = value?.locked ? { actions: [{ id: 'ev-amend', label: 'Amend' }], overflow: [open] }
    : proposal ? { start: [{ id: 'ev-reject', label: 'Reject', role: 'destructive' }], actions: [{ id: 'ev-edit', label: 'Edit' }, { id: 'ev-accept', label: 'Accept', icon: 'check', role: 'primary' }],
        overflow: [{ id: 'ev-nr', label: 'Not reported' }, ...derive, open] }
    // Mark checked, as in Notes, Patients and Certainty (W6 review)
    : value && checkable(value) ? { actions: [{ id: 'ev-edit-value', label: 'Edit' }, { id: 'ev-check', label: 'Mark checked', icon: 'check', role: 'primary' }],
        overflow: [{ id: 'ev-nr', label: 'Not reported' }, ...derive, open] }
    : value ? { actions: [{ id: 'ev-edit-value', label: 'Edit' }], overflow: [{ id: 'ev-nr', label: 'Not reported' }, ...derive, open] }
    : { actions: [{ id: 'ev-nr', label: 'Not reported' }], overflow: [...derive, open] };
  return inspectorActions({ label: 'Decide this cell', id: 'ev-foot', ...spec });
}

/**
 * The foot's buttons, in `host`. `onEdit(initial)` edits the cell in place in the grid and returns true; when it cannot (the panel lies over the
 * grid) the value is typed in a one-field dialog instead.
 */
export function wireDecision(host, { paperId, columnId, column, value, proposal, ctx, onChange, onEdit = () => false }) {
  // an SD a paper gives only as an SE or a 95% CI of the mean is derived here,
  // by the stated formula, with the arm's n (plan G6)
  const { base, outcomeId } = splitField(columnId), sdArm = /^sd(_t|_c)?$/.exec(base);
  host.querySelector('#ev-accept')?.addEventListener('click', () => { try { accept(paperId, columnId); } catch (err) { ctx.say?.(err.message); return; } onChange(); });
  host.querySelector('#ev-edit')?.addEventListener('click', async () => {
    if (onEdit()) return;
    const v = await ask(column.label, { value: proposal.value, confirm: 'Accept' });
    if (v != null) { try { accept(paperId, columnId, { editedValue: v }); } catch (err) { ctx.say?.(err.message); return; } onChange(); }
  });
  host.querySelector('#ev-reject')?.addEventListener('click', async () => { const why = await ask('Reason', { placeholder: 'Why (optional). The next extraction of this field reads it', confirm: 'Reject' }); if (why != null) { reject(paperId, columnId, why); onChange(); } });
  host.querySelector('#ev-nr')?.addEventListener('click', () => { notReported(paperId, columnId); onChange(); });
  host.querySelector('#ev-check')?.addEventListener('click', () => {
    checkValue(paperId, columnId, checkedStamp());
    onChange();
  });
  // a locked value changes only by an amendment with its reason, which is logged (plan G4)
  host.querySelector('#ev-amend')?.addEventListener('click', async () => {
    const text = await askText(`${column.label}: amended value`, { value: String(value.reported_value ?? ''), confirm: 'Next' });
    if (text == null || !text.trim() || text.trim() === String(value.reported_value ?? '')) return;
    const why = await ask('Reason for the amendment', { placeholder: 'Why the locked value changes', confirm: 'Amend' });
    if (!why?.trim()) return;
    amendValue(paperId, columnId, text, why); onChange();
  });
  host.querySelector('#ev-sd')?.addEventListener('click', async () => {
    const nId = fieldFor(`n${sdArm[1] || ''}`, outcomeId), n = acceptedCount(valueOf(get(), { study: paperId, column: nId }));
    const text = await ask(`${column.label} from an SE or a 95% CI`, { placeholder: 'SE, or lower to upper', confirm: 'Derive' });
    if (text == null) return;
    const r = sdFrom(text, n);
    if (r.error) { ctx.say?.(r.error); return; }
    const shown = String(Number(r.value.toPrecision(6))), evidence = await heldEvidence(paperId, columnId);
    setAnchoredValue(paperId, columnId, { reported_value: shown, normalized_value: Number(shown), origin: 'derived', extractor: 'manual (derived)',
      evidence, rationale: `Derived from ${text.trim()} with n = ${n}`, derivation: r.derivation });
    onChange();
  });
  // An accepted value corrected by hand keeps its evidence; the rationale says what it was.
  host.querySelector('#ev-edit-value')?.addEventListener('click', async () => {
    if (onEdit()) return;
    const was = String(value.reported_value ?? '');
    const v = await askText(column.label, { value: was, confirm: 'Save' });
    if (v == null || v.trim() === was) return;
    // a number column keeps a number, read as a typed cell is ("0,72", "1,234")
    const numeric = column.type === 'number' || column.type === 'integer', n = numeric ? cellNumber(v, column.type) : NaN, evidence = await heldEvidence(paperId, columnId);
    setAnchoredValue(paperId, columnId, { reported_value: v.trim(), normalized_value: Number.isFinite(n) ? (column.type === 'integer' ? Math.round(n) : n) : v.trim(), origin: 'manual', extractor: 'manual (edited)',
      evidence, rationale: `Edited by hand; was “${was.slice(0, 200)}”` });
    onChange();
  });
  host.querySelector('#ev-open')?.addEventListener('click', () => ctx.openDocument(paperId, null));
}
