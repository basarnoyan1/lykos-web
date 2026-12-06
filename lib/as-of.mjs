// The project as it was at a commit of its folder's history (lib/vcs.mjs), for the query key `at` (lib/project-query.mjs runQuery;
// docs/Datasets_as_queries_2026-11.md, step 5): a table of the record at two dates (the included studies before and after an amendment,
// the classes as they were coded on 3 Nov 2026) is a saved query, not a copy made by a script. `at` is a commit's id (or its start), a
// tag, or a date (YYYY-MM-DD: the last commit made on or before that day, in UTC). Each section the project holds now is read as the
// commit left it; a section that commit did not have is absent. runQuery is synchronous, so the first ask starts the read and is told to
// ask again; the state is then kept (a commit does not change). In the app the open folder's history is read; a Node tool names its folder
// first (useAsOfFolder) and awaits loadAsOf before it runs the query.
import { registerAsOf, holdAsOf, queriesOf, QueryError } from './project-query.mjs';
import { vcs, PROJECT } from './vcs.mjs';
import { lib_text$isoDay as isoDay } from "../boot.mjs";

let folderOf = null, vcsOpts = {};
const byFolder = new WeakMap();   // folder -> Map(at -> state | Promise | Error)
const cacheOf = folder => { if (!byFolder.has(folder)) byFolder.set(folder, new Map()); return byFolder.get(folder); };

/** The folder whose history `at` reads: get() answers it (lib/projects.mjs activeFolder in the app; tools/backup-refs.mjs readOnlyFolder in Node). */
export function useAsOfFolder(get, opts = {}) { folderOf = get; vcsOpts = opts; }

const DAY = /^\d{4}-\d{2}-\d{2}$/;
async function commitOf(v, at) {
  if (!DAY.test(at)) { const c = await v.show(at); if (!c) throw new Error(`No commit "${at}" in the folder's history`); return c; }
  const end = `${at}T23:59:59.999Z`;
  const hit = (await v.log({ limit: 1e6 })).find(c => String(c.at) <= end);
  if (!hit) throw new Error(`The folder's history has no commit on or before ${at}`);
  return hit;
}

// a commit id stays what it is; HEAD, a tag or a date from today on can move, so they are kept a minute (MOVING_MS)
const MOVING_MS = 60_000;
const moving = at => at === 'HEAD' || (DAY.test(at) ? at >= isoDay() : !/^[0-9a-f]{6,}$/i.test(at));
const fresh = e => e && !(e instanceof Promise) && !(e instanceof Error) && (!e.until || e.until > Date.now());

/** Reads the project at `at` (sections named as in `s`, the project now) into the cache; resolves the state. `folder`: this folder's history (a Node tool), not the one useAsOfFolder named. */
export async function loadAsOf(s, at, { folder: given = null } = {}) {
  const folder = given || folderOf?.();
  if (!folder) throw new QueryError('The project as of a date needs its folder\'s history; this project has no folder open');
  const cache = cacheOf(folder), key = String(at);
  if (fresh(cache.get(key))) return cache.get(key).state;
  if (cache.get(key) instanceof Promise) return cache.get(key);
  // under the step cache (tools/lykos-step.mjs) the project at a commit id is a fact of that commit, not of the history around it: the
  // walk back through its parents is not noted as the step's input, only the commit (the history only grows, so every new commit would
  // otherwise make a build that reads the project at a past commit run again)
  const trace = globalThis[Symbol.for('lykos.stepTrace')], fixed = trace && !moving(key) && !DAY.test(key);
  const p = (async () => {
    const v = vcs(folder, vcsOpts), c = fixed ? await trace.untracedAsync(() => commitOf(v, key)) : await commitOf(v, key), out = {}, dec = new TextDecoder();
    if (fixed) trace.noteFact(`commit ${c.id}`, c.id);
    for (const k of Object.keys(s)) {
      const b = fixed ? await trace.untracedAsync(() => v.read(c.id, `${PROJECT}#${k}`)) : await v.read(c.id, `${PROJECT}#${k}`);
      if (b) out[k] = JSON.parse(dec.decode(b));
    }
    if (!Object.keys(out).length) throw new Error(`The commit ${c.id.slice(0, 10)} of ${key} holds no project data`);
    Object.defineProperty(out, 'asOf', { value: { at: key, commit: c.id, when: c.at }, enumerable: false });
    return out;
  })();
  cache.set(key, p);
  // a failure is kept for the next synchronous ask to report, then dropped, so the ask after it reads again
  try { const st = await p; cache.set(key, { state: st, until: moving(key) ? Date.now() + MOVING_MS : 0 }); return st; } catch (e) { cache.set(key, e); throw e; }
}

/**
 * Before a query runs in a call made once (a Node tool, a render): every `at` the query and its joins name, read from the folder's history.
 * One query with `at`: the project at that point and the query without it. A query with joins: each point is held for the queries run on `s`
 * (project-query holdAsOf), so each reads its own point and a join without `at` reads the project now. -> { s, query }
 */
export async function readyAsOf(s, query, { folder = null } = {}) {
  const all = queriesOf(query), ats = [...new Set(all.map(x => x.at).filter(x => x != null && x !== '').map(String))];
  if (!ats.length) return { s, query };
  if (all.length === 1) { const { at, ...rest } = query; return { s: await loadAsOf(s, String(at), { folder }), query: rest }; }
  for (const at of ats) holdAsOf(s, at, await loadAsOf(s, at, { folder }));
  return { s, query };
}

registerAsOf((s, at) => {
  const folder = folderOf?.();
  if (!folder) throw new QueryError('The project as of a date needs its folder\'s history; this project has no folder open');
  const cache = cacheOf(folder), e = cache.get(String(at));
  if (e instanceof Error) { cache.delete(String(at)); throw new QueryError(e.message); }
  if (fresh(e)) return e.state;
  if (!(e instanceof Promise)) loadAsOf(s, at).catch(() => {});
  return null;
});

// in the app: the open folder (lib/projects.mjs), unless a caller named one
if (typeof window !== 'undefined') import('./projects.mjs').then(m => { if (!folderOf) folderOf = () => m.activeFolder?.() || null; }).catch(() => {});
