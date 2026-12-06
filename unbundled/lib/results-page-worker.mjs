// The summary page's compare off the page's thread (lib/results-page.mjs comparedOffThread): the page in the folder and the new page, as
// bytes given whole, read and compared by lib/results-page-read.mjs compareWith. Answers { value: { same, changes } } or { error }.
import { compareWith } from './results-page-read.mjs';

self.onmessage = async ({ data: { old, now, changes = false } }) => {
  try {
    const text = b => new TextDecoder().decode(b);
    self.postMessage({ value: await compareWith(text(old), text(now), { changes }) });
  } catch (err) { self.postMessage({ error: err?.message || String(err) }); }
};
