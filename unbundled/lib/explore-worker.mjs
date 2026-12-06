// Explore's and the change advice's fits (lib/explore-run.mjs), off the page's thread. A question on Syntheses › Explore pools each level
// and tests them (lib/change-explore.mjs explore: 0.1 to 0.6 s on the sham review, 28 Nov 2026), and the Advisor's change advice asks one
// such question per planned subgroup (about 0.8 s), so a press froze the page for that long. A worker of its own, not the change worker
// (lib/change-worker.mjs): a question does not wait behind the syntheses' fit (about 27 s on the sham review), and an edit to Explore's code
// leaves the fit's code hash (app/fit-code.mjs) and so the fits kept between sessions as they are. Nothing here is kept between sessions.
// Messages: lib/explore-work.mjs; the reply is { id, value } or { id, error }. This file exports nothing: the build replaces it with a stub.
import { exploreWork } from './explore-work.mjs';

if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = e => {
    const msg = e.data || {};
    try { self.postMessage({ id: msg.id, value: exploreWork(msg) }); } catch (err) { self.postMessage({ id: msg.id, error: String(err?.message || err) }); }
  };
}
