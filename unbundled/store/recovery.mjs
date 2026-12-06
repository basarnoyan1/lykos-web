// The browser's own storage of the project (IndexedDB 'lykos-project', store 'state'): the conditional write of the project and its
// meta record, and the recovery copies with their small records, retention and listing. Moved out of store.mjs (structure audit step 8),
// which stays the entry and re-exports what it exported. This part keeps no store state: what it reads of the store (the backend, the
// screening log still to come, the copy without connection keys) and the count it sets come through `host`, which store.mjs binds as it starts.
import { idbStore } from '../lib/idb.mjs';
import { gzipText, gunzipBlob } from '../lib/gzip.mjs';
import { figureRefs } from '../lib/figures.mjs';
import { cellCountOf } from '../lib/cells.mjs';

/** What store.mjs lends: { backend(), lateLog(), portableState(st), counted(n) } (the recovery-copy count it keeps). Bound once, before any call. */
let host = null;
export const bindRecovery = h => { host = h; };

const { open: openDb, op: dbOp } = idbStore('lykos-project', 'state', 'Storage transaction aborted');
export { dbOp };

// Every project kept in this browser profile shares one recovery store, so a
// copy's key names the project it came from ("recovery:<time>:<rand>@<owner>"),
// and Settings lists, counts and restores only the open project's own copies
// without reading the others. Keys from before this carry no owner and belong
// to the local project, which was the only one then.
export const LOCAL_CHANNEL = 'lykos-project';
export const recoveryOwner = () => host.backend()?.channel || LOCAL_CHANNEL;
const ownerOfKey = key => { const k = String(key); const at = k.indexOf('@'); return at < 0 ? LOCAL_CHANNEL : k.slice(at + 1); };
export const ownsRecovery = key => String(key).startsWith('recovery:') && ownerOfKey(key) === recoveryOwner();
const recoveryKey = () => `recovery:${Date.now().toString(36)}:${Math.random().toString(36).slice(2)}@${recoveryOwner()}`;
export const newToken = () => globalThis.crypto?.randomUUID?.() || recoveryKey();

// A recovery copy is a whole project. Beside each one is a small record of
// what it holds ('recovery-meta:<same suffix>'), so Settings lists copies
// without reading every project back; a copy from before these records gets
// one the first time it is listed.
const META = 'recovery-meta:';
export const metaKeyOf = key => META + String(key).slice('recovery:'.length);
const copyFacts = (copy, reason = '') => ({ at: copy?.savedAt || 0, papers: copy?.papers?.length || 0,
  values: cellCountOf(copy), figures: figureRefs(copy || {}), ...(reason ? { reason } : {}) });
function putCopy(store, copy, key, reason) {
  // A recovery copy never carries a connection key (plan §6.2a); restoring one keeps this machine's.
  copy = host.portableState(copy);
  store.put(copy, key);
  store.put(copyFacts(copy, reason), metaKeyOf(key));
}
// A copy is kept compressed (plan "Footprint" Task 4): `{ gz: bytes, savedAt, saveToken }`, read back through gunzip. A copy kept
// by an earlier version (the project object itself) still reads. The text is taken at once from the state as it is, so a save
// that follows while the copy compresses changes nothing in it, and waits for nothing.
export const isPacked = v => v && typeof v === 'object' && (v.gz instanceof Uint8Array || (typeof Blob !== 'undefined' && v.gz instanceof Blob));
async function unpack(v) {
  if (!isPacked(v)) return v;
  return JSON.parse(await gunzipBlob(v.gz instanceof Uint8Array ? new Blob([v.gz]) : v.gz));
}
export function snapshotOf(copy, reason) {
  const portable = host.portableState(copy);
  return { text: JSON.stringify(portable), facts: copyFacts(portable, reason), savedAt: portable.savedAt || 0, saveToken: portable.saveToken || '' };
}
export async function packed(snap) {
  return { gz: new Uint8Array(await (await gzipText(snap.text)).arrayBuffer()), savedAt: snap.savedAt, saveToken: snap.saveToken };
}
/** When a copy was made, from its key; null for a key that does not say. */
export const recoveryMadeAt = key => {
  const m = /^recovery:([0-9a-z]+):/.exec(String(key));
  const t = m ? parseInt(m[1], 36) : NaN;
  return Number.isFinite(t) && t > 0 ? t : null;
};

/**
 * Retention for one project's recovery copies (plan §4.15b): the newest
 * RECOVERY_KEEP are kept and the rest are pruned (until 18 Nov 2026 also the
 * newest copy of each of the last 7 days: 8 copies of 26 MB on one project, the
 * owner's choice). The newest copy is always kept, a
 * copy whose key does not say when it was made is never pruned, and another
 * project's copies are never considered. A copy kept before something one-way
 * (KEPT_APART: a trim, a normalize that dropped values, a save over the day's
 * start that the folder's backup failed to keep; review F13, F7, F28) is kept
 * apart: it neither counts toward that rule nor is pruned by it, and only the
 * newest KEPT_APART_MAX of each such reason are kept. `reasons` maps a key to
 * its copy's reason. Answers the keys to prune.
 */
export const RECOVERY_KEEP = 3;
export const BEFORE_TRIM = 'before trim';
export const BEFORE_NORMALIZE = 'before normalize';
export const DAY_START = "the day's start, folder backup failed";
// A window's edits that a newer save replaced (store.mjs, a stale save) live only in their copy: kept apart too, the newest
// REPLACED_MAX of them. 5 Dec 2026: format-8 saves were all refused as stale, the rerun's copies pushed the person's out of the
// newest three, and hand edits made in the window between two applies were lost.
export const NEWER_SAVE = 'newer save on disk', CONFLICTED = 'edits that conflicted with a newer save', REPLACED_MAX = 10;
export const KEPT_APART = Object.freeze([BEFORE_TRIM, BEFORE_NORMALIZE, DAY_START, NEWER_SAVE, CONFLICTED]), KEPT_APART_MAX = 20;
const apartMax = reason => (reason === NEWER_SAVE || reason === CONFLICTED ? REPLACED_MAX : KEPT_APART_MAX);
export function recoveryPrunable(keys, now = Date.now(), reasons = new Map()) {
  const apart = k => KEPT_APART.includes(reasons.get(k));
  const drop = [];
  for (const reason of KEPT_APART) {
    const own = keys.filter(k => reasons.get(k) === reason).map(k => ({ k, t: recoveryMadeAt(k) })).filter(x => x.t != null).sort((a, b) => b.t - a.t);
    drop.push(...own.slice(apartMax(reason)).map(x => x.k));
  }
  const dated = keys.filter(k => !apart(k)).map(k => ({ k, t: recoveryMadeAt(k) })).filter(x => x.t != null).sort((a, b) => b.t - a.t);
  const keep = new Set(dated.slice(0, RECOVERY_KEEP).map(x => x.k));
  return [...dated.filter(x => !keep.has(x.k)).map(x => x.k), ...drop];
}
export const ownKeys = async () => (await dbOp('readonly', s => s.getAllKeys())).filter(ownsRecovery);
/** Prunes the open project's copies by the retention rule; answers how many it keeps. */
export async function pruneRecoveries(now = Date.now()) {
  const keys = await ownKeys();
  // each copy's reason, from its record: a copy kept apart is never taken for an ordinary one (a record that does not read counts as one)
  const facts = await getMany(keys.map(metaKeyOf));
  const reasons = new Map(keys.map((k, i) => [k, facts[i]?.reason || '']));
  const drop = recoveryPrunable(keys, now, reasons);
  if (drop.length) await dbOp('readwrite', s => { for (const k of drop) { s.delete(k); s.delete(metaKeyOf(k)); } });
  return keys.length - drop.length;
}
/** Keeps the open project as it is now (`copy`) as a compressed recovery copy, then applies the retention rule; answers the count. */
export async function keepCopy(copy, reason, key = recoveryKey(), extra = null) {
  // a copy of the window's project while the log's earlier entries are still to come says how many it lacks (restoreRecovery puts them back)
  const before = host.lateLog() && copy && Array.isArray(copy.screeningLog) ? host.backend()?.lateLogCount?.() || 0 : 0;
  if (before > 0) copy = { ...copy, screeningLogBefore: before };
  const snap = snapshotOf(copy, reason);   // taken now, before anything else can change the state
  if (extra) Object.assign(snap.facts, extra);
  // a copy is the whole project: the sections the read left on disk (on demand) are put in from the folder, as the head this window holds
  // names them; a copy that cannot have them is not kept (the caller's refusal says so)
  const lacking = [...(host.backend()?.unloaded?.() || [])].filter(k => !Object.prototype.propertyIsEnumerable.call(copy, k));
  if (lacking.length) {
    const { values } = await host.backend().demandSections(lacking);
    const add = lacking.filter(k => values[k] !== undefined).map(k => `,${JSON.stringify(k)}:${JSON.stringify(values[k])}`).join('');
    if (lacking.some(k => values[k] === undefined && host.backend()?.unloaded?.().has(k))) throw new Error(`the copy lacks ${lacking.join(', ')}, which could not be read`);
    if (add) snap.text = `${snap.text.slice(0, -1)}${add}}`;
  }
  const value = await packed(snap);
  snap.facts.bytes = value.gz.length;
  await dbOp('readwrite', s => { s.put(value, key); s.put(snap.facts, metaKeyOf(key)); });
  try { return await pruneRecoveries(); } catch { return (await ownKeys().catch(() => [key])).length; }
}
/**
 * Once a session, after load: the open project's copies kept by an earlier version (whole objects) are compressed, one at a time,
 * each in its own transaction and only if the copy is still there unchanged. Answers how many were compressed.
 */
export async function compactRecoveries() {
  let done = 0;
  for (const key of await ownKeys().catch(() => [])) {
    const value = await dbOp('readonly', s => s.get(key)).catch(() => null);
    if (!value || isPacked(value) || typeof value !== 'object') continue;
    const snap = snapshotOf(value), next = await packed(snap);
    const ok = await openDb().then(d => new Promise(resolve => {
      const t = d.transaction('state', 'readwrite'), st = t.objectStore('state'), r = st.get(key);
      let wrote = false;
      r.onsuccess = () => {
        const cur = r.result; if (!cur || isPacked(cur) || (cur.savedAt || 0) !== (value.savedAt || 0)) return;
        st.put(next, key); wrote = true;
        const m = st.get(metaKeyOf(key));
        m.onsuccess = () => st.put({ ...(m.result || snap.facts), bytes: next.gz.length }, metaKeyOf(key));
      };
      t.oncomplete = () => resolve(wrote); t.onerror = () => resolve(false); t.onabort = () => resolve(false);
    })).catch(() => false);
    if (ok) done++;
  }
  return done;
}

// The read and conditional write share one IndexedDB transaction. Two tabs
// cannot both pass a separate read and then overwrite each other's project.
//
// The save's identity is also kept on its own small record, 'meta'. Reading
// the whole project back to compare one token cost as much as writing it (180
// ms a save at 20,000 records, bench/perf); the meta record answers the usual
// case, where nobody else saved. The project itself is read only when meta is
// missing (a project saved before meta existed) or names another save, so a
// meta record out of step with the project can never cause a false conflict.
// A build without meta that writes the project leaves meta behind; such a
// write is not seen as a conflict by this check, which is why every write
// here keeps both records in the same transaction.
const identity = rec => rec ? { savedAt: rec.savedAt || 0, saveToken: rec.saveToken || '' } : null;
const isNewer = (disk, expectedAt, expectedToken) => Boolean(disk) && (disk.saveToken
  ? disk.saveToken !== expectedToken
  : (disk.savedAt || 0) > expectedAt);
export function commitProject(snapshot, expectedAt, expectedToken) {
  return openDb().then(d => new Promise((resolve, reject) => {
    const tx = d.transaction('state', 'readwrite');
    const store = tx.objectStore('state');
    let result = null;
    const commit = () => {
      store.put(snapshot, 'project');
      store.put(identity(snapshot), 'meta');
      result = { conflict: false };
    };
    const decide = disk => {
      if (!isNewer(identity(disk), expectedAt, expectedToken)) { commit(); return; }
      const key = recoveryKey();
      putCopy(store, snapshot, key, 'conflict');
      result = { conflict: true, disk, key };
    };
    const meta = store.get('meta');
    meta.onsuccess = () => {
      if (meta.result && !isNewer(meta.result, expectedAt, expectedToken)) { commit(); return; }
      const read = store.get('project');
      read.onsuccess = () => decide(read.result);
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
  }));
}

// Several records in one read transaction, in the order asked.
export const getMany = keys => !keys.length ? Promise.resolve([]) : openDb().then(d => new Promise((resolve, reject) => {
  const t = d.transaction('state', 'readonly'), s = t.objectStore('state'), out = new Array(keys.length);
  keys.forEach((k, i) => { const r = s.get(k); r.onsuccess = () => { out[i] = r.result; }; });
  t.oncomplete = () => resolve(out);
  t.onerror = () => reject(t.error);
}));
/** The open project's recovery copies, newest first, read from their small records. */
export async function listRecoveries() {
  let keys = await ownKeys();
  if (keys.length) { try { await pruneRecoveries(); keys = await ownKeys(); } catch {} }
  const facts = await getMany(keys.map(metaKeyOf));
  const copies = [];
  for (let i = 0; i < keys.length; i++) {
    let f = facts[i];
    if (!f) {   // a copy kept before its record existed: read once, then recorded
      const data = await dbOp('readonly', s => s.get(keys[i]));
      f = copyFacts(await unpack(data));
      await dbOp('readwrite', s => s.put(f, metaKeyOf(keys[i]))).catch(() => {});
    }
    copies.push({ key: keys[i], at: f.at || 0, papers: f.papers || 0, values: f.values || 0, made: recoveryMadeAt(keys[i]), ...(f.reason ? { reason: f.reason } : {}), ...(f.bytes ? { bytes: f.bytes } : {}) });
  }
  host.counted(copies.length);
  return copies.sort((a, b) => b.at - a.at || (b.made || 0) - (a.made || 0));
}
export async function readRecovery(key) {
  if (!String(key).startsWith('recovery:')) throw new Error('Invalid recovery key');
  if (!ownsRecovery(key)) throw new Error('This recovery copy belongs to another project');
  return unpack(await dbOp('readonly', s => s.get(key)));
}
