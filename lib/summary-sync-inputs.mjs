/** How long nothing may change before the page is built: two minutes (the owner's choice, 17 Nov 2026), ten since 22 Nov 2026 (the owner:
 *  "dont make the summary updates that often please my app freezes too often"). */
export const IDLE_MS = 10 * 60_000;
/** The least time between two builds the scheduler starts by itself (22 Nov 2026, the same words): an hour. Sync now is not held by it. */
export const MIN_GAP_MS = 60 * 60_000;

/**
 * The project's sections the page never shows: a change in one of them leaves it as it is (the log of jobs and notifications, the
 * assistant's threads and costs, proposals waiting for review, the folder's own bookkeeping). Every other section may be shown, so a change
 * in it marks the page stale; a section that turns out not to matter costs a build that writes nothing (writeResultsPage's same-data rule).
 */
// the model-call log, its totals, the instructions and the proposals are not quiet since 18 Nov 2026: the Overview prints the AI-use
// statement made from them (lib/results-report.mjs aiUsePart); a call marks the page stale and the idle wait gathers a run of calls into one build
export const QUIET_SECTIONS = new Set(['jobs', 'notifications', 'aiKindTotals',
  'activeChatId', 'threads', 'todos', 'notes', 'projectNotes', 'savedAt', 'importWatch', 'autoSync', 'rejections', 'referenceLookups',
  'reviewRuns', 'robSweeps', 'folderInit']);

/**
 * The saved head as the page sees it: the head with its section hashes, the quiet sections left out (tools/summary-sync-worker.mjs
 * compares two of these to know whether a save is worth a build). No decompression and no joined project read.
 */
export function reportInputsText(head) {
  const inputs = { ...head, ...head?.$sections };
  delete inputs.$sections;
  for (const key of QUIET_SECTIONS) delete inputs[key];
  return JSON.stringify(inputs);
}

/**
 * What a summary page is made from, as one key (27 Nov 2026, "summary page runs take too much time and compute"): the saved head as the
 * page sees it, the viewer's build, the manuscript files' stamps and the page's name. A build whose key is the key of the page last written
 * would write the same page, so it is not made at all. SHA-256, 32 hex digits.
 */
export async function pageInputsKey({ headText, build = '', docs = [], stem = '', folder = '' }) {
  let head = headText;
  try { head = reportInputsText(JSON.parse(headText)); } catch { /* not JSON: the text itself */ }
  const text = JSON.stringify([head, String(build), docs, String(stem), String(folder)]);
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...d.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}
