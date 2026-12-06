// Reading a results page back (lib/results-page.mjs): the snapshot it holds, whether a new page holds the same data and viewer, and what
// changed since it (lib/results-changes.mjs). Kept apart from the page's build so a module worker can run it (lib/results-page-worker.mjs):
// parsing the old page's snapshot is one JSON.parse that cannot be sliced (about 65 ms in WebKit for Sham's, 24 Nov 2026), and the compare
// and the changes are half a second more of the page's thread (row 66 (d)). No document, no store: the same code runs in Node, on the page's
// thread and in the worker.
import { lib_gzip$gunzipBlob as gunzipBlob } from "../boot.mjs";

export const yieldNow = () => new Promise(r => setTimeout(r, 0));

/** JSON.stringify(v), the same text, made an array element or an entry of an object at a time (two levels down) with the thread given back
 *  between slices of about 25 ms. */
export async function stringifyPaced(v, slice = 25) {
  let t = performance.now();
  const plain = x => x && typeof x === 'object' && typeof x.toJSON !== 'function';
  const walk = async (x, depth) => {
    if (depth >= 2 || !plain(x)) {
      const text = JSON.stringify(x);
      if (performance.now() - t >= slice) { await yieldNow(); t = performance.now(); }
      return text;
    }
    if (Array.isArray(x)) { const els = []; for (const e of x) els.push((await walk(e, depth + 1)) ?? 'null'); return `[${els.join(',')}]`; }
    const parts = [];
    for (const [k, e] of Object.entries(x)) { const text = await walk(e, depth + 1); if (text !== undefined) parts.push(`${JSON.stringify(k)}:${text}`); }
    return `{${parts.join(',')}}`;
  };
  return walk(v, 0);
}

const unBase64 = b64 => typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(b64, 'base64')) : Uint8Array.from(atob(b64), c => c.charCodeAt(0));
/** The bytes of a base64 text, in slices of 32 K characters with the thread given back between them (a 10 MB part held it for a second in the web view). */
export async function unBase64Paced(b64, slice = 20) {
  if (typeof Buffer !== 'undefined') return unBase64(b64);
  const text = b64.replace(/\s+/g, ''), pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0, out = new Uint8Array(text.length / 4 * 3 - pad);
  let at = 0, t = performance.now();
  for (let i = 0; i < text.length; i += 32768) {
    const bin = atob(text.slice(i, i + 32768));
    for (let j = 0; j < bin.length; j++) out[at++] = bin.charCodeAt(j);
    if (performance.now() - t >= slice) { await yieldNow(); t = performance.now(); }
  }
  return out;
}

/** The snapshot a results page holds, or null. */
export async function snapshotIn(html) {
  const m = /<script type="application\/octet-stream" id="rv-data">([^<]*)<\/script>/.exec(String(html || ''));
  if (!m) return null;
  const ev = /<script type="application\/octet-stream" id="rv-ev">([^<]*)<\/script>/.exec(String(html));
  try {
    const snap = JSON.parse(await gunzipBlob(new Blob([await unBase64Paced(m[1].trim())])));
    if (ev) snap.sources = JSON.parse(await gunzipBlob(new Blob([await unBase64Paced(ev[1].trim())])));
    return snap;
  } catch { return null; }
}

// the same data is the same page: the day it was made, the build that made it and the digest of the rest are not part of it
export const strip = x => ({ ...x, about: { ...x.about, generated: '', commit: '', digest: '' } });
// nor is the AI-use statement alone: a model call changes its counts, and a page rewritten for that alone would churn the shared folder
const sameSnapshot = async (a, b) => { const quiet = x => ({ ...strip(x), report: { ...x.report, aiUse: '' } }); return !!a && !!b && (await stringifyPaced(quiet(a))) === (await stringifyPaced(quiet(b))); };
const part = (html, id) => new RegExp(`<script type="application/octet-stream" id="${id}">([^<]*)</script>`).exec(html)?.[1] || '';

/**
 * The page `now` (its HTML) against the page it replaces, `old`: { same } when it holds the same data (lib/results-page.mjs strip: not its
 * date, build or digest, nor the AI-use statement alone) with the same viewer (its script and stylesheet as the file holds them: gzip of the
 * same text is the same bytes), else { changes } since `old` (lib/results-changes.mjs; { first: true, failed: true } when they cannot be
 * worked out; asked for with `changes` even when the page is the same). `snapshot` is the new page's snapshot when the caller holds it, else
 * read from `now`.
 */
export async function compareWith(old, now, { snapshot = null, changes: always = false } = {}) {
  const was = await snapshotIn(old), next = snapshot || await snapshotIn(now);
  const sameViewer = ['rv-js', 'rv-css', 'rv-neuro'].every(id => part(old, id) === part(now, id));
  const same = sameViewer && await sameSnapshot(was, next);
  if (same && !always) return { same };
  const changes = await import('./results-changes.mjs').then(m => m.changesSince(was, next)).catch(() => ({ first: !was, failed: true }));
  return { same, changes };
}
