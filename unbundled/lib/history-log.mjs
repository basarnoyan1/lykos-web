// The project's one log (data structure step 8, part 3; docs/Data_Structure_Step8.md, "One log"): the four kinds of entry that are
// written once and never changed: screening decisions, data changes, allocation steps and model calls. Part 3a: every writer goes
// through appendLog and the harness checks logDigest; the entries still live under today's keys, so no stored byte changes. Part 3c
// keeps them on disk as one section; then only this module and the format code name the keys.
import { sha256 } from './sha256.mjs';

/** The kinds: the state key that holds each, its order there, and how many it keeps (0: all). */
export const LOG_KINDS = Object.freeze({
  screening: Object.freeze({ key: 'screeningLog', newestFirst: false, cap: 0 }),
  dataChange: Object.freeze({ key: 'dataChangeLog', newestFirst: false, cap: 0 }),
  allocation: Object.freeze({ key: 'allocationLog', newestFirst: false, cap: 0 }),
  modelCall: Object.freeze({ key: 'aiCalls', newestFirst: true, cap: 1000 }),
});
const kindOf = kind => { const k = LOG_KINDS[kind]; if (!k) throw new Error(`no log kind "${kind}"`); return k; };
const listAt = (state, key) => (Array.isArray(state?.[key]) ? state[key] : []);

/** A kind's entries, oldest first (a new array; the entries are the state's own). */
export function logOf(state, kind) {
  const k = kindOf(kind), list = listAt(state, k.key);
  return k.newestFirst ? [...list].reverse() : [...list];
}

/** How many entries a kind holds (no copy). */
export const logCount = (state, kind) => listAt(state, kindOf(kind).key).length;

/** A kind's entries, newest first (a new array). */
export function logNewest(state, kind) {
  const k = kindOf(kind), list = listAt(state, k.key);
  return k.newestFirst ? [...list] : [...list].reverse();
}

/** The newest `n` entries of a kind, oldest first, copying only those (a progress page's last 200 of Sham's screening log). */
export function logTail(state, kind, n) {
  const k = kindOf(kind), list = listAt(state, k.key);
  return k.newestFirst ? list.slice(0, n).reverse() : list.slice(Math.max(0, list.length - n));
}

/** A kind's newest entry, or undefined. */
export function logLatest(state, kind) {
  const k = kindOf(kind), list = listAt(state, k.key);
  return k.newestFirst ? list[0] : list[list.length - 1];
}

/**
 * Takes the entries `pred` picks out of a kind's log (changing `state`) and answers how many went. The one use: an import undone takes
 * back the protocol amendment it logged (lib/screening-batch.mjs). `removeEmpty` takes the key away when nothing is left, as the state
 * before a first entry had none.
 */
export function dropLog(state, kind, pred, { removeEmpty = false } = {}) {
  const k = kindOf(kind);
  if (!Array.isArray(state?.[k.key])) return 0;
  const was = state[k.key].length;
  state[k.key] = state[k.key].filter(e => !pred(e));
  if (removeEmpty && !state[k.key].length) delete state[k.key];
  return was - (state[k.key]?.length ?? 0);
}

/** Adds `entry` to its kind's log in `state` (which it changes, as an update's function does) and returns the entry. */
export function appendLog(state, kind, entry) {
  const k = kindOf(kind);
  // newest first: a new array, as lib/ai.mjs always wrote it (an unshift through the store's change recorder would record every index)
  if (k.newestFirst) { const next = [entry, ...listAt(state, k.key)]; state[k.key] = k.cap ? next.slice(0, k.cap) : next; return entry; }
  const list = Array.isArray(state[k.key]) ? state[k.key] : (state[k.key] = []);
  list.push(entry);
  if (k.cap && list.length > k.cap) list.splice(0, list.length - k.cap);
  return entry;
}

const time = e => { const t = Date.parse(e?.at); return Number.isFinite(t) ? t : null; };
/**
 * One timeline of the kinds asked for (all by default): `{ kind, entry }`, oldest first. Each kind keeps its own order; across kinds
 * entries go by `at`, an entry with no readable time right after the one before it in its kind. `since` (ISO or ms) keeps entries at
 * or after it; `limit` keeps the newest that many.
 */
export function logEntries(state, { kinds = Object.keys(LOG_KINDS), since = null, limit = 0 } = {}) {
  const lists = kinds.map(kind => logOf(state, kind).map(entry => ({ kind, entry })));
  // a stable k-way merge: an untimed entry takes its predecessor's time, so it never jumps ahead of it
  const keyed = lists.map(l => { let last = -Infinity; return l.map(x => { const t = time(x.entry); if (t != null) last = Math.max(last, t); return [last, x]; }); });
  const pos = keyed.map(() => 0), out = [];
  for (;;) {
    let best = -1;
    for (let i = 0; i < keyed.length; i++) if (pos[i] < keyed[i].length && (best < 0 || keyed[i][pos[i]][0] < keyed[best][pos[best]][0])) best = i;
    if (best < 0) break;
    out.push(keyed[best][pos[best]++][1]);
  }
  const from = since == null ? null : typeof since === 'number' ? since : Date.parse(since);
  const kept = Number.isFinite(from) ? out.filter(x => { const t = time(x.entry); return t == null || t >= from; }) : out;
  return limit > 0 ? kept.slice(-limit) : kept;
}

/** Each kind's count and the sha256 of its entries as stored: the harness's check that a change kept the history (log.json). */
export function logDigest(state) {
  return Object.fromEntries(Object.entries(LOG_KINDS).map(([kind, k]) => {
    const list = listAt(state, k.key);
    return [kind, { key: k.key, count: list.length, sha256: sha256(JSON.stringify(list)) }];
  }));
}
