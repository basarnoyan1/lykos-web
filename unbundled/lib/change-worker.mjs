// The change syntheses' worker (lib/change-run.mjs): the model of lib/change-synthesis.mjs is fitted here, off the page's thread, from the
// rows and plan the page hands over. It answers the Syntheses list first, then the effects source the figures draw (leave one out and the
// serious adverse events are fitted only for that one), the syntheses source the tables read and the moderators' association rule (3 Nov
// 2026: a table over the syntheses source, or the display-item checks' rule, fitted the whole model again on the page's thread, 3.7 s on the
// sham review), in the same code as the page would run, so the numbers are the same.
// The list is its numbers (lib/change-list-facts.mjs) and the effects their facts (lib/change-tables.mjs effectFactsOf): the page prints them
// (lib/change-list-items.mjs, lib/change-table-words.mjs), so those words are outside the fit's hash.
// Messages: { id, rows, allRows, studyNames, plan } → { id, part, value } for each of PARTS in order, or { id, error }.
import { changeSynthesis } from './change-synthesis.mjs';
import { effectFactsOf, synthesisFactsOf, associationOf } from './change-tables.mjs';
import { changeListFacts } from './change-list-facts.mjs';

self.onmessage = e => {
  const { id, rows, allRows, studyNames, plan } = e.data || {};
  try {
    const m = changeSynthesis(null, plan, { rows, allRows, studyNames });
    self.postMessage({ id, part: 'list', value: changeListFacts(m) });
    self.postMessage({ id, part: 'effects', value: effectFactsOf(m) });
    self.postMessage({ id, part: 'table', value: synthesisFactsOf(m) });
    // a review without moderators has no rule: kept as a value all the same, so the page knows it was asked
    self.postMessage({ id, part: 'association', value: associationOf(m) || { none: true } });
  } catch (err) { self.postMessage({ id, error: String(err?.message || err) }); }
};
