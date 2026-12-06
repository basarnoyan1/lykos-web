import { lib_governance_state$addMonths as addMonths } from "../boot.mjs";
import { longDate } from './declarations.mjs';
const has = v => !!String(v ?? '').trim();
// ---- dates -----------------------------------------------------------------------

// Identifier shapes, used only to name the registry in a sentence.
const REGISTRIES = [
  [/^NCT\d{8}$/i, 'ClinicalTrials.gov'], [/^ISRCTN\d+$/i, 'ISRCTN'], [/^CRD\d+$/i, 'PROSPERO'], [/^INPLASY\d+/i, 'INPLASY'],
  [/osf\.io\//i, 'OSF Registries'], [/^ACTRN\d+/i, 'ANZCTR'], [/^DRKS\d+/i, 'DRKS'], [/^ChiCTR/i, 'ChiCTR'], [/^CTRI\//i, 'CTRI'],
  [/^jRCT/i, 'jRCT'], [/^UMIN\d+/i, 'UMIN-CTR'], [/^PACTR\d+/i, 'PACTR'], [/^IRCT\d+/i, 'IRCT'],
  [/^\d{4}-\d{6}-\d{2}$/, 'EU Clinical Trials Register'], [/^\d{4}-\d{6}-\d{2}-\d{2}$/, 'CTIS'], [/aspredicted\.org/i, 'AsPredicted'],
];
/** The registry an identifier looks like it belongs to, or ''. A pattern match, not a lookup. */
export function registryOf(id) {
  const s = String(id || '').trim().replace(/^(?:PROSPERO\s+|ClinicalTrials\.gov\s+)/i, '');
  return REGISTRIES.find(([re]) => re.test(s))?.[1] || '';
}

const day = d => { if (!has(d)) return null; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d instanceof Date ? d.toISOString() : String(d)); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
/**
 * Whether registration was prospective, when results fall due, and the
 * methods sentence: `{ prospective, note, resultsDue, sentence }`.
 * `prospective` is null when either date is missing. `resultsDue` is
 * `{ date, label }` or null; the 12-month rule is a common registry rule,
 * stated as such.
 */
export function registrationDates({ registeredAt, firstEnrolmentAt, primaryCompletionAt, registry = '', id = '' } = {}) {
  const r = day(registeredAt), e = day(firstEnrolmentAt), c = day(primaryCompletionAt);
  const prospective = r && e ? r <= e : null;
  const note = prospective == null
    ? (r ? 'Date of first enrolment not recorded.' : 'Date of registration not recorded.')
    : prospective ? 'Registered on or before the first participant was enrolled (prospective).'
      : 'Registered after the first participant was enrolled (retrospective); say so in the paper, with the reason.';
  const resultsDue = c ? { date: addMonths(c, 12), label: 'Primary completion plus 12 months: a common registry rule; check the registry.' } : null;
  const name = registry || registryOf(id);
  const sentence = has(id) || r
    ? `This study was registered${name ? ` with ${name}` : ''}${has(id) ? ` (${String(id).trim()})` : ''}${r ? ` on ${longDate(r)}` : ''}${prospective === true ? ', before enrolment of the first participant' : prospective === false ? ', after enrolment of the first participant' : ''}.`
    : '[Registration: name the registry, the identifier and the date of registration.]';
  return { prospective, note, resultsDue, sentence };
}
