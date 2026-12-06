// The resampling's worker (lib/resampling-job.mjs): the permutation tests and the trial bootstrap of the change syntheses, off the page's
// thread, one chunk at a time (lib/resampling-run.mjs). Each finished chunk is kept in IndexedDB (lykos-resampling) under its task's name,
// data fingerprint, chunk sizes and seed, the things that decide its draws, so a worker stopped by a new change or a closed window resumes
// where it was, and a task whose data comes back to a state already run is not run again.
// Messages: { rows, plan } → { type: 'plan', names } (the tasks whose stored result is not of their data now), then for each { type: 'chunk',
// name, done, of } and { type: 'result', name, result }, then { type: 'done' }; or { type: 'error', error }.
import { resamplingOf } from './change-synthesis.mjs';
import { pendingTasks, nextChunk } from './resampling-run.mjs';

const DB = 'lykos-resampling', STORE = 'chunks', KEEP = 4;
let dbP = null;
const db = () => (dbP ||= new Promise((resolve, reject) => {
  const req = indexedDB.open(DB, 1);
  req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
  req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
})).catch(() => null);
const keyOf = t => [t.name, t.fingerprint, JSON.stringify(t.chunks), t.seed ?? ''].join('|');
async function read(t) {
  const d = await db(); if (!d) return null;
  return new Promise(resolve => { try { const r = d.transaction(STORE).objectStore(STORE).get(keyOf(t)); r.onsuccess = () => resolve(r.result || null); r.onerror = () => resolve(null); } catch { resolve(null); } });
}
/** Keeps a task's chunks (and its result once done), and lets go of what the same task kept for older data. */
async function keep(t, value) {
  const d = await db(); if (!d) return;
  await new Promise(resolve => {
    try {
      const tx = d.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE), key = keyOf(t);
      st.put({ ...value, at: Date.now() }, key);
      // the same task's chunks for its last KEEP sets of data stay (data that changes and changes back resumes); older ones go
      const c = st.openCursor(), same = [];
      c.onsuccess = () => { const k = c.result; if (k) { if (String(k.key).startsWith(`${t.name}|`) && k.key !== key) same.push([k.value?.at || 0, k.key]); k.continue(); return; }
        same.sort((a, b) => b[0] - a[0]).slice(KEEP - 1).forEach(([, x]) => st.delete(x)); };
      tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
    } catch { resolve(); }
  });
}

/** The work of one message: `post` answers as the worker does; `kept` reads and keeps a task's chunks (IndexedDB here, a Map in a test). */
export async function resamplingWork({ rows, plan } = {}, post, kept = { read, keep }) {
  try {
    const data = resamplingOf(plan, rows), todo = pendingTasks(data.tasks, plan?.resampling?.results);
    post({ type: 'plan', names: todo.map(t => t.name) });
    for (const t of todo) {
      const saved = await kept.read(t);
      if (saved?.result) { post({ type: 'result', name: t.name, result: saved.result }); continue; }
      const done = saved?.chunks || [];
      for (;;) {
        const step = nextChunk(t, data, done);
        if (step.result) { await kept.keep(t, { chunks: done, result: step.result }); post({ type: 'result', name: t.name, result: step.result }); break; }
        done.push(step.chunk);
        await kept.keep(t, { chunks: done });
        post({ type: 'chunk', name: t.name, done: done.length, of: t.chunks.length });
      }
    }
    post({ type: 'done' });
  } catch (err) { post({ type: 'error', error: String(err?.message || err) }); }
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = e => resamplingWork(e.data, m => self.postMessage(m));
