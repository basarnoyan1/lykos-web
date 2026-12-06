// The evidence-check dialog as declarations (docs/Evidence_Checks.md, "Dialog"), on the pattern of views/screening-bars.mjs: what each bar
// IS, with no DOM and no store. views/evidence-check-dialog.mjs renders them with the shared builders; the tests render them under Node.
import { lib_ui_actions$CH_STEPS as CH_STEPS } from "../boot.mjs";

/** The three answers in the order of the decision bar and the keys: id, label, key, icon (the icons of agree, disagree and unsure). */
export const ANSWERS = Object.freeze([['true', 'True', '1', 'check'], ['false', 'False', '2', 'close'], ['more', 'Needs more evidence', '3', 'minus']]);
const chOf = text => CH_STEPS.find(c => c >= String(text).length) ?? CH_STEPS.at(-1);

/**
 * The head: Previous and Next (J and K), the queue's name, where this check is in it ("3 of 12", in a slot as wide as the queue's last), the
 * and Close. `m`: { at, total }.
 */
export function headSpec(m) {
  const at = m.total ? `${m.at + 1} of ${m.total}` : 'None open';
  return { kind: 'head', label: 'Claims to check', id: 'ec-head', stack: false,
    lead: { title: 'Claims to check', level: 'h2', nav: [
      { id: 'ec-prev', label: 'Previous', icon: 'chevron-left', kbd: 'J', disabled: !(m.at > 0) },
      { id: 'ec-next', label: 'Next', icon: 'chevron-right', kbd: 'K', disabled: !(m.at < m.total - 1) }] },
    status: { text: at, ch: chOf(`${Math.max(m.total, 100)} of ${Math.max(m.total, 100)}`), id: 'ec-at' },
    actions: [{ id: 'ec-close', label: 'Close', icon: 'close', role: 'quiet', attrs: { 'aria-label': 'Close' } }],
    overflow: [{ id: 'ec-export', label: 'Export evidence', icon: 'export' }] };
}

/**
 * The strip under the head: which queue is shown, the agents' asks or the app's own (from the proof checker and the record), with its name
 * drawn in front. `filters`: [[id, label]]; none (no app-made source) draws no strip.
 */
export function stripSpec({ filter = 'agents', filters = [] } = {}) {
  if (!(filters?.length > 1)) return null;
  return { kind: 'strip', label: 'Queue', id: 'ec-strip', view: { id: 'ec-filter', label: 'Show', showLabel: true, attr: 'data-ec-filter', kind: 'segmented', value: filter, items: filters } };
}

/**
 * The decision bar: the note, then True, False and Needs more evidence as equal columns (keys 1, 2, 3). `mine` is this person's latest
 * answer, shown pressed. False opens the corrected value as a menu (the options, the value typed), Needs more evidence what is missing, so
 * nothing is drawn above the bar. `disabled`: the project is read-only or locked.
 */
export function footSpec({ mine = '', note = '', disabled = false } = {}) {
  return { kind: 'foot', label: 'Answer', id: 'ec-foot', equal: true,
    filters: [{ type: 'field', id: 'ec-note', label: 'Note', placeholder: 'Note', width: 'flex', maxlength: 2000, value: note, attrs: { title: 'Note (N)', ...(disabled ? { disabled: '' } : {}) } }],
    actions: ANSWERS.map(([id, label, kbd, icon]) => ({ id: `ec-${id}`, label, kbd, icon, pressed: mine === id, disabled, attrs: { 'data-verdict': id } })) };
}
