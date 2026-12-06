// Data structure step 8, empty sections (docs/Data_Structure_Step8.md): the placeholders a head may leave out, as their text (store.mjs
// EMPTY's, without the sections a project is made of and declarations, which a normaliser fills whatever is stored). A head left without
// them (tools/lykos-convert.mjs --empty-sections) stays so: its writer leaves each out again while it holds its default (absentDefaults,
// lib/project-format.mjs splitParts `absent`); the app reads a missing one as its default (normalizeProject). Pure; off the first view's graph.
export const DEFAULT_TEXT = Object.freeze({
  assessments: '{}', prisma: '{}', analysis: 'null', searches: '[]', notes: '[]', collections: '[]', merged: '[]', protocol: 'null',
  todos: '[]', templates: '[]', proposals: '{}', runs: '[]', threads: '[]', rejections: '[]', datasets: '[]', dataChangeLog: '[]',
  dataLocks: '{}', dataVerification: '{}', dataSettings: '{"requireReason":false}', allocations: '[]', allocationLog: '[]',
  trialOperations: 'null', imagingMeasurements: '[]', journalProfile: 'null', reviewRounds: '[]', reviewRuns: '[]',
  customInstruments: '[]', swim: 'null', registration: 'null', ethics: 'null', sap: 'null', spiritSchedule: 'null', checklistChoice: 'null',
  qual: 'null', extractionSummary: 'null',
});
const entries = keys => new Map(keys.map(k => [k, DEFAULT_TEXT[k]]));
/** Every placeholder, for splitParts' `absent`: what a conversion leaves out. */
export const allDefaults = () => entries(Object.keys(DEFAULT_TEXT));
/** The placeholders a head leaves out (inline and in `$sections`), for splitParts' `absent`: its writer leaves each out again while it
 *  holds its default. None for anything but a sectioned head (an object with `$sections`): a new folder and a format-1 file write every key. */
export function absentDefaults(head) {
  if (!head || typeof head !== 'object' || !head.$sections || typeof head.$sections !== 'object') return new Map();
  return entries(Object.keys(DEFAULT_TEXT).filter(k => !Object.hasOwn(head, k) && !Object.hasOwn(head.$sections, k)));
}
