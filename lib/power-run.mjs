// Keep completed and in-flight simulations by design. Queue workers so switching
// analyses cannot launch a bank of concurrent REML fits. A packaged build also
// keeps its last 12 completed checks across sessions, keyed by code and inputs.
import { lib_idb$idbStore as idbStore } from "../boot.mjs";

const recent = new Map(), pending = new Map();
const cache = idbStore('lykos-power', 'results', 'Power cache unavailable');
let queue = Promise.resolve();
function workerResult(design) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./power-worker.mjs', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { worker.terminate(); resolve(data); };
    worker.onerror = e => { worker.terminate(); reject(new Error(e.message || 'Power worker unavailable')); };
    try { worker.postMessage(design); } catch (err) { worker.terminate(); reject(err); }
  });
}
async function diskKey(text) {
  const build = globalThis.document?.querySelector('meta[name="lykos-build"]')?.content;
  if (!build || !globalThis.indexedDB || !globalThis.crypto?.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return build + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
async function readOrRun(key, design, run) {
  const disk = await diskKey(key).catch(() => null);
  if (disk) {
    const kept = await cache.op('readonly', s => s.get('recent')).catch(() => null);
    const value = kept?.find(e => e.key === disk)?.value;
    if (value) return value;
  }
  const result = await run(design);
  if (disk && !result.reason) await cache.op('readwrite', s => {
    const req = s.get('recent');
    req.onsuccess = () => s.put([{ key: disk, value: result }, ...(req.result || []).filter(e => e.key !== disk)].slice(0, 12), 'recent');
  }).catch(() => {});
  return result;
}
export function runPower(design, run = workerResult) {
  const key = JSON.stringify(design);
  if (recent.has(key)) return Promise.resolve(recent.get(key));
  if (pending.has(key)) return pending.get(key);
  const job = queue.then(() => readOrRun(key, design, run)).then(result => {
    if (!result.reason) {
      recent.set(key, result);
      if (recent.size > 12) recent.delete(recent.keys().next().value);
    }
    return result;
  }).finally(() => pending.delete(key));
  pending.set(key, job);
  queue = job.catch(() => {});
  return job;
}
