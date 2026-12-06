// The records behind each box of the PRISMA-IPD diagram (plan v1 step 6, the owner on 5 Dec 2026: "i hope we can draw it in our style"):
// a box clicked on the app-style figure opens its studies or participants in the right pane, as PRISMA 2020's boxes do
// (lib/prisma-records.mjs boxDetail). The lists come from the same pass that counts them (lib/prisma-ipd.mjs deriveIpd), so a list and its
// count cannot drift. A count entered over the project's own has no records: the pane says it was entered, and where it was read from.
import { deriveIpd, prismaIpdData } from './prisma-ipd.mjs';
import { IPD_FIELDS, enteredCounts, sourceOf, sourceLine } from './prisma-ipd-entry.mjs';

/** The boxes as the diagram draws them (lib/prisma-ipd.mjs prismaIpdFlow), each with the counts it prints. */
export const IPD_BOXES = {
  'ipd-db':          { label: 'Studies identified through database searching', fields: ['identified_db'] },
  'ipd-other':       { label: 'Studies identified through other sources', fields: ['identified_other'] },
  'ipd-dedup':       { label: 'Studies after duplicates removed', fields: ['after_duplicates'] },
  'ipd-screened':    { label: 'Studies screened for eligibility', fields: ['screened'] },
  'ipd-excluded':    { label: 'Studies excluded', fields: ['excluded'] },
  'ipd-sought':      { label: 'Studies for which IPD were sought', fields: ['sought'] },
  'ipd-notSought':   { label: 'Eligible studies for which IPD were not sought', fields: ['not_sought'] },
  'ipd-provided':    { label: 'Studies for which IPD were provided', fields: ['provided_studies', 'provided_participants', 'no_data_participants'] },
  'ipd-notProvided': { label: 'Studies for which IPD were not provided', fields: ['notprovided_studies', 'notprovided_participants'] },
  'ipd-agg':         { label: 'Studies with aggregate data', fields: ['aggregate_studies', 'aggregate_participants'] },
  'ipd-ipd':         { label: 'IPD analysed', fields: ['analysed_studies', 'analysed_participants', 'excluded_participants'] },
  'ipd-aggData':     { label: 'Aggregate data analysed', fields: ['agg_analysed_studies', 'agg_analysed_participants'] },
};
const LABEL = Object.fromEntries(IPD_FIELDS.map(f => [f.id, f.label]));

const paper = (p, note = '') => ({ id: p.id, label: p.label || p.title || p.id, title: p.title && p.title !== p.label ? p.title : '', year: p.year || '', note });
// a participant is not a record of the library: listed by name, not opened as a study
const person = x => ({ id: String(x.id), label: x.label || String(x.id), title: '', year: '', note: x.why || '', plain: true });
const byReason = (list, reason) => {
  const g = new Map();
  for (const p of list) { const r = reason(p) || 'No reason recorded'; if (!g.has(r)) g.set(r, []); g.get(r).push(paper(p, r)); }
  return [...g].map(([name, records]) => ({ name, records })).sort((a, b) => b.records.length - a.records.length);
};

/** The record lists by count field, from one pass over the project. */
function listsOf(s) {
  const l = {};
  deriveIpd(s, l);
  const sought = l.decided.filter(p => !l.plain.includes(p));
  const rows = list => ({ records: list.map(p => paper(p)) });
  return {
    after_duplicates: rows(l.decided), screened: rows(l.decided),
    excluded: { records: l.plain.map(p => paper(p, l.reason(p))), groups: byReason(l.plain, l.reason) },
    sought: rows(sought),
    provided_studies: rows(l.providedStudies), provided_participants: { records: l.people.map(person) },
    notprovided_studies: { records: l.noIpd.map(p => paper(p, l.reason(p))), groups: byReason(l.noIpd, l.reason) },
    analysed_studies: rows(l.analysedStudies), analysed_participants: { records: l.analysed.map(person) },
    excluded_participants: { records: l.excludedParticipants.map(person) },
  };
}

/**
 * One box's counts in the shape of lib/prisma-records.mjs boxDetail, so views/prisma-records-panel.mjs shows either:
 * { id, label, parts: [{ field, label, count, manual, projectCount, records, groups, unlisted, note }] }, or null for another key.
 */
export function ipdBoxDetail(s, id) {
  const box = IPD_BOXES[id];
  if (!box) return null;
  const derived = deriveIpd(s), shown = prismaIpdData(s, { ...derived }), typed = enteredCounts(s.prismaIpd), lists = listsOf(s);
  const num = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  return { id, label: box.label, parts: box.fields.map(field => {
    const count = num(shown[field]), projectCount = num(derived[field]);
    const manual = (field in typed && derived[field] !== typed[field]) || (field === 'identified_other' && projectCount !== count);
    const base = { field, label: LABEL[field] || field, count, manual, projectCount, records: [], groups: [], unlisted: 0, note: '' };
    const read = sourceLine(sourceOf(s.prismaIpd, field) || (field === 'identified_other' ? sourceOf(s.prismaIpd, 'other_sources') : null));
    if (manual) return { ...base, note: read ? `Read from ${read}` : 'Entered by hand.' };
    const set = lists[field];
    if (!set) return { ...base, note: count == null ? 'No count yet.' : '' };
    const unlisted = Math.max(0, (count ?? 0) - set.records.length);
    return { ...base, records: set.records, groups: set.groups || [], unlisted, note: unlisted ? `${unlisted} not listed in Patients` : '' };
  }) };
}
