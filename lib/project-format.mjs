// Project file format 2 (owner, 31 Oct 2026): .lykos/project.json is a small head; each large section is a gzip file beside it,
// .lykos/project/<name>-<sha12>.json.gz, named by its content hash so a new version never changes a file a head already names.
//   head = the project minus its large sections, plus `format: 2` and `$sections: { name: { file, sha256, bytes } }`.
//   A section present inline in the head wins over `$sections` (a hand edit); the next save splits it again.
//   `$abstracts` ({ id: text }) holds the records' abstracts as a section of its own, however small, made from the records written
//   (Ruling 7: a record without an abstract has none in it), and is named even when empty, so a format-1 sidecar left in the folder is
//   never read back in. A restore and `lykos compact` never lose one (Ruling 23, carryAbstracts).
//   Format 1 (one project.json) is read as it is and written by nothing but a folder that writes only text: one file, the abstracts on
//   their records. Its abstracts sidecar of 31 October 2026 (.lykos/abstracts.json.gz, or .json) is still read where a head names no
//   `$abstracts` (SIDECAR, readSidecar), and written by nothing; `lykos compact --write` folds it into `$abstracts` and moves it out.
// Format 3 (chunked sections, docs/superpowers/specs/2026-11-01-chunked-sections-design.md): the head's shape is format 2's, with
// `format: 3`, SECTION_MIN_3 for a section file, and a section of CHUNK_MIN or more split into chunks. Its `$sections` entry is
//   { kind: 'map', buckets: B, chunks: [[sha256, bytes], …] }  a key in bucket fnv1a32(utf8(key)) % B (B a power of two), or
//   { kind: 'list', per: P, chunks: [[sha256, bytes], …] }     items [i·P, (i+1)·P) in chunk i;
// Format 4 (storage design, step B, 15 Nov 2026): format 3's head, and a whole write cuts a list where its records choose (an insert or a
// removal changes one chunk; by position, every later chunk moved) and buckets a map by the keys of the member that holds most of it:
//   { kind: 'list', by: 'id', per: P, counts: [n0, n1, …], chunks }  item i ends a chunk when its chunk holds floor(P/4) items or more and
//     fnv1a32(its key) < floor(2^32 / (P - floor(P/4))), its key its `id` when that is a non-empty string, else its JSON text; or when its
//     chunk holds 4·P items (cutEnds); chunk i holds counts[i] items;
//   { kind: 'nest', key: K, buckets: B, chunks }  the member K (a map, at least 3/4 of the text) by bucket fnv1a32(key) % B: chunk 0 is the
//     section with K's bucket 0, chunk i > 0 is {"K": bucket i}; valueChecks ({ v, studies }) by study.
// A format-3 folder stays format 3 (an older Lykos still opens it); a new or format-1 folder is written as format 4, and lykos-compact
// --write takes a format-2 or 3 folder to format 4 (every section split again). A format-4 head may still name format-3 entries.
// chunk i is the file chunkFile(name, i, sha256), the gzip of the chunk's JSON text ({…} of its keys in their section order, or […]).
// A writer passes the head it replaces (`previous`) so a section keeps its buckets or per until its average chunk leaves
// [CHUNK_TARGET/4, 4·CHUNK_TARGET] (chunkSection): a decision then changes one chunk, and a rebalance (every chunk rewritten) is rare.
// Every size here is a JSON text's string length (UTF-16 units), as the SECTION_MIN threshold is; `bytes` in an entry is UTF-8.
// Pure: no I/O, no hashing of its own (the caller supplies a synchronous `hash(text) -> sha256 hex`), no gzip. The Node and Rust
// writers and readers (tools/project-file.mjs, the folder backend) do the files and the compression.

// Retired Safari fallback at the root of a project. Existing snapshots can still be imported.
export const VISIBLE_COPY = 'Lykos project.json';
export const isVisibleCopy = name => name === VISIBLE_COPY || name === VISIBLE_COPY + '.gz';

// FORMAT, the highest format the Node tools read (tools/project-file.mjs, which joins chunks; project_file.rs's FORMAT is 5 too, and its
// layout_format is layoutFormat's rule, so the Rust CLI, the desktop's native writer and its history read and write a converted project).
// APP_FORMAT, the app's (lib/section-files.mjs, lib/projects.mjs, store.mjs PROJECT_FORMAT): its folder backend joins chunks too.
export const FORMAT = 8;
export const APP_FORMAT = 8;
export const WRITE_FORMAT = 4;                 // the format a new or format-1 folder is written in (15 November 2026: format 4); a format-3 folder stays 3 (lykos-compact --write takes it to 4)
export const CHUNKED = 3;                      // the first format whose large sections are chunked
export const BY_ID = 4;                        // the first format whose lists are cut by record and whose maps may nest (step B)
// Format 5 is format 4 with the cells' proofs kept apart (data structure step 3: lib/cells.mjs proofsApart, section cellProofs). A head
// is written 5 exactly when its project says so (dataLayout.proofs), else at most 4, so a Lykos that reads 4 refuses a converted project
// (it would show rows without evidence and could write evidence into the rows) and an undone conversion is a format-4 folder again.
export const PROOFS_APART = 5;
// Format 6 is format 5 with the values kept by level, in buckets by study (data structure step 5: lib/cells.mjs levelsApart,
// lib/cells.mjs levelledOf; dataLayout.levels), so a Lykos that reads 5 refuses a project whose values section it would misread.
export const LEVELS_APART = 6;
// Format 7 is format 6 with the patient rows kept in buckets by study (data structure step 5, second part: lib/patient-cases.mjs storedPatients,
// lib/cells.mjs patientsApart; dataLayout.patients), so a Lykos that reads 6 refuses a project whose patient section it would misread.
export const PATIENTS_APART = 7;
// Format 8 is format 7 with the app's own state (APP_KEYS) in .lykos/app.json, out of the head and the history (step 8, part 2;
// dataLayout.app; docs/Data_Structure_Step8.md), written whole before the head. A Lykos that reads 7 refuses it (it would save empty
// settings over them). Undone, the keys are inline in a format-7 head and app.json is not read. libraryTrash and trimmed stay data.
export const APP_APART = 8;
export const APP_FILE = '.lykos/app.json';
export const APP_KEYS = Object.freeze(['activeChatId', 'autoSync', 'folderInit', 'folderMap', 'importWatch', 'modelTeams', 'settings']);
const APP_SET = new Set(APP_KEYS);
export const isAppKey = k => APP_SET.has(k);
// `settings` is split: these keys (who works here, keys, models, notifications, paper sources) go to app.json; every other key, a research
// choice (measure, method, dualScreening, patientCases, screeningRank, the journal's styles) or one not listed, stays in the head and history.
export const APP_SETTINGS = Object.freeze(['agent', 'ai', 'aiDetail', 'aiLocalOnly', 'braveKey', 'models', 'ncbiEmail', 'ncbiKey', 'notifications',
  'openalexKey', 'pdfSources', 'retractionFreshDays', 'reviewerInitials', 'reviewerName', 'scidbMirror', 'scihubMirror', 'showMcp', 'tinyfishKey', 'yourName']);
const APP_SETTING = new Set(APP_SETTINGS);
const plainObject = v => v && typeof v === 'object' && !Array.isArray(v);
/** A settings object's [research part, app part]. */
export const splitSettings = v => {
  const data = {}, app = {};
  if (plainObject(v)) for (const [k, x] of Object.entries(v)) (APP_SETTING.has(k) ? app : data)[k] = x;
  return [data, app];
};
/** A commit's state, restored onto a format-8 folder whose project now is `current`: the commit holds no app state (nor the app part of
 *  settings), so today's is kept with it; a format-7 commit holds its own inline and is left as it is. Answers a new state. */
export function keepAppState(state, current) {
  if (!state || layoutNeeds(state.dataLayout) < APP_APART || !current) return state;
  const out = { ...state };
  for (const k of APP_KEYS) if (k !== 'settings' && !Object.hasOwn(out, k) && Object.hasOwn(current, k)) out[k] = current[k];
  out.settings = { ...splitSettings(current.settings)[1], ...splitSettings(out.settings)[0] };
  return out;
}
export const appApart = format => Number(format) >= APP_APART;
/** app.json's new text from a save's app parts ([[key, text, or null for the file's]]) and the file's text now: the keys the parts name;
 *  null when they name none (a restore of a format-8 commit holds no app state) or nothing changes. */
export function appText(appParts, currentText) {
  if (!appParts?.length) return null;
  let now = {};
  try { const v = currentText ? JSON.parse(currentText) : {}; if (v && typeof v === 'object' && !Array.isArray(v)) now = v; } catch { /* unreadable: written again */ }
  const pieces = [];
  for (const [k, t] of appParts) {
    if (t === undefined) continue;
    if (t === null) { if (Object.hasOwn(now, k)) pieces.push(`${JSON.stringify(k)}:${JSON.stringify(now[k])}`); continue; }
    pieces.push(`${JSON.stringify(k)}:${t}`);
  }
  const text = `{${pieces.join(',')}}`;
  return text === currentText ? null : text;
}
/** app.json's state put on a project joined from a format-8 head, in place (a key inline in the head wins); none read adds nothing. */
export function withAppState(project, text) {
  if (!project || typeof project !== 'object' || !text) return project;
  let app;
  try { app = JSON.parse(text); } catch { return project; }
  if (!app || typeof app !== 'object' || Array.isArray(app)) return project;
  for (const k of APP_KEYS) {
    if (!Object.hasOwn(app, k)) continue;
    // settings: the head's research part and app.json's app part, joined (the head's wins a key both hold)
    if (k === 'settings' && plainObject(app.settings)) project.settings = { ...app.settings, ...(plainObject(project.settings) ? project.settings : {}) };
    else if (!Object.hasOwn(project, k)) project[k] = app[k];
  }
  return project;
}
const layoutOf = text => { try { return typeof text === 'string' ? JSON.parse(text) : null; } catch { return null; } };
// the format a project's dataLayout asks for: 8 with its app state apart too, 7 with its patient rows by study too, 6 with its values by level, 5 with its proofs apart,
// else 0 (at most 4)
export const layoutNeeds = l => (Number(l?.proofs) >= 1 ? (Number(l?.levels) >= 1 ? (Number(l?.patients) >= 1 ? (Number(l?.app) >= 1 ? APP_APART : PATIENTS_APART) : LEVELS_APART) : PROOFS_APART) : 0);
// a head's format for a project whose `dataLayout` JSON text is this: undefined (none) at most 4; null (unchanged section) keeps `format`
export const layoutFormat = (format, layoutText) => {
  if (layoutText === null) return format;
  const need = layoutNeeds(layoutOf(layoutText));
  return need ? Math.max(Math.min(format, PROOFS_APART - 1), need) : Math.min(format, BY_ID);
};
export const SECTION_MIN = 256 * 1024;         // a section this large or larger goes to its own file (format 2)
export const SECTION_MIN_3 = 4 * 1024;         // the same in format 3: the head holds only what is truly small (1 Nov 2026 tuning)
export const CHUNK_MIN = 1024 * 1024;          // format 3: a map or list section this large or larger is chunked (2 × CHUNK_TARGET)
export const CHUNK_TARGET = 512 * 1024;        // format 3: the size a chunk is made about
export const ABSTRACTS = '$abstracts';
export const SKIP = new Set(['format', '$sections']);
/** The prune (Ruling 25): a section file that neither the head just written, nor the head it replaced, nor the head on disk names goes
 *  once older than SECTION_GRACE by max(mtime, ctime) (a writer puts its files in place before its head names them; ctime is when a sync
 *  client brought one, whatever mtime it kept); a writer's leftover temporary file once older than TEMP_GRACE. */
export const SECTION_GRACE = 60_000, TEMP_GRACE = 10 * 60_000;
/** The files of .lykos/project/ a prune may remove: a section file (NAME-SHA12.json.gz) or a chunk file (NAME.I-SHA12.json.gz), or the temporary file of one that a writer which
 *  stopped left: tools/project-file.mjs's and project_file.rs's `<file>.tmp-<pid>[-<n>]`, the shell's `.<file>.<uuid>.lykos-tmp`
 *  (saving.rs). project_file.rs `prunable` is the same rule. */
export const PRUNABLE = /^(?:[^/.][^/]*-[0-9a-f]{12}\.json\.gz(?:\.tmp-[\d-]+)?|\.[^/]+-[0-9a-f]{12}\.json\.gz\.[0-9a-f-]+\.lykos-tmp)$/;
/** How old a prunable file must be before it goes: TEMP_GRACE for a temporary file, else SECTION_GRACE (project_file.rs grace_of). */
export const graceOf = name => (/\.json\.gz\.tmp-[\d-]+$|\.lykos-tmp$/.test(name) ? TEMP_GRACE : SECTION_GRACE);
/** Format 1's abstracts sidecar, in .lykos/ (read only): the gzip one first, then the plain one. */
export const SIDECAR = ['abstracts.json.gz', 'abstracts.json'];

/** The abstracts of a sidecar's text: { id: text }, or {} when it does not read. */
export function readSidecar(text) {
  try { const a = JSON.parse(text); return a?.kind === 'lykos-abstracts' && a.abstracts && typeof a.abstracts === 'object' ? a.abstracts : {}; } catch { return {}; }
}

/** Puts each abstract of `abstracts` ({ id: text }) back on its record; a record that has its own keeps it. Changes `state` in place. */
export function mergeAbstracts(state, abstracts) {
  if (!abstracts || !Array.isArray(state?.papers)) return state;
  for (const p of state.papers) if (p && p.abstract === undefined && typeof p.id === 'string' && typeof abstracts[p.id] === 'string') p.abstract = abstracts[p.id];
  return state;
}

/**
 * Ruling 23 (no write may lose abstracts): each record of `state` that has no abstract takes the one its record in `current` (the project
 * as it is on disk, joined) has. For a restore of a copy whose records carry none (a copy taken before the 31 Oct 2026 flip: the abstracts
 * were in the sidecar). Changes `state` in place; answers how many it put back.
 */
export function carryAbstracts(state, current) {
  if (!Array.isArray(state?.papers) || !Array.isArray(current?.papers)) return 0;
  const had = new Map(current.papers.filter(p => typeof p?.id === 'string' && typeof p.abstract === 'string').map(p => [p.id, p.abstract]));
  let n = 0;
  state.papers = state.papers.map(p => (p && typeof p === 'object' && p.abstract === undefined && had.has(p.id) ? (n++, { ...p, abstract: had.get(p.id) }) : p));
  return n;
}

/** The records without their abstracts; `kept` (a Map, changed in place) gains each record's abstract. Answers { papers, changed }. */
export function stripAbstracts(papers, kept) {
  let changed = false;
  const out = (papers || []).map(p => {
    if (!p || typeof p.abstract !== 'string' || typeof p.id !== 'string') return p;
    if (kept.get(p.id) !== p.abstract) { kept.set(p.id, p.abstract); changed = true; }
    const { abstract, ...rest } = p;
    return rest;
  });
  return { papers: out, changed };
}

// `bytes` in $sections is the UTF-8 length of the section's text (what the file holds uncompressed), so JS and Rust heads agree. Counted
// without allocating an encoded copy. The 256 kB threshold uses the string length (UTF-16 units).
export function utf8Length(text) {
  if (globalThis.Buffer?.byteLength) return globalThis.Buffer.byteLength(text, 'utf8');
  // A large ASCII JSON chunk has one byte per code unit. The native string
  // search avoids a JavaScript loop over every byte of a section on save.
  if (text.length >= 256 && !/[^\x00-\x7f]/.test(text)) return text.length;
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xD800 && c < 0xDC00 && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xFC00) === 0xDC00) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

/** The file a section is stored in: project/NAME-SHA12.json.gz (SHA12: the first 12 characters of the hash), relative to .lykos/. */
/** A section name that can be part of a file name: letters, digits and `_`, an optional leading `$`. Anything else (a `/`, `..`) is refused
 *  before it reaches a path (a crafted project file must not write outside `.lykos/project/`). */
export const SECTION_NAME = /^\$?[A-Za-z0-9_]+$/;
export const checkSectionName = name => { if (typeof name !== 'string' || !SECTION_NAME.test(name)) throw new Error(`a section name that cannot be a file name: ${JSON.stringify(name)}`); return name; };
export const sectionFile = (name, sha256) => `project/${checkSectionName(name).replace(/^\$/, '')}-${sha256.slice(0, 12)}.json.gz`;
/** The file chunk `i` of a chunked section is stored in: project/NAME.I-SHA12.json.gz, relative to .lykos/. */
export const chunkFile = (name, i, sha256) => `project/${checkSectionName(name).replace(/^\$/, '')}.${i}-${sha256.slice(0, 12)}.json.gz`;
/** Whether a `$sections` entry is a chunked section's (format 3). */
export const isChunked = entry => !!entry && typeof entry === 'object' && Array.isArray(entry.chunks);

/**
 * The screening log after the first view (open-size brief, 1 Nov 2026): of a chunked log (a list entry), the chunks the open leaves for
 * later, 0 to `from`, keeping the last ones, which hold at least LOG_TAIL entries (the Overview's recent work reads the last 200). 0 when
 * nothing is left (a log in one file, or in so few chunks that the tail is all of it). project-prefetch.js asks for the same files.
 */
export const LOG_TAIL = 200;
export function lateLogChunks(entry) {
  if (!isChunked(entry) || entry.kind !== 'list' || !Number.isInteger(entry.per) || entry.per < 1) return 0;
  const n = entry.chunks.length;
  if (entry.by === 'id') {
    // cut by record: the last chunks whose counts hold LOG_TAIL items, and one more (as by position); counts unreadable: none late
    const counts = countsOf(entry);
    if (!counts) return 0;
    let tail = 0;
    for (let i = n - 1, sum = 0; i >= 0 && sum < LOG_TAIL; i--) { sum += counts[i]; tail++; }
    return Math.max(0, n - Math.min(n, tail + 1));
  }
  const tail = Math.min(n, Math.ceil(LOG_TAIL / entry.per) + 1);
  return Math.max(0, n - tail);
}

/** How many items the chunks before chunk `c` of a list entry hold: c·per by position (every chunk but the last holds per), the sum of
 *  the counts cut by record; null when the entry does not say. */
export function itemsBefore(entry, c) {
  if (!isChunked(entry) || entry.kind !== 'list' || !Number.isInteger(entry.per) || entry.per < 1) return null;
  if (entry.by !== 'id') return c * entry.per;
  const counts = countsOf(entry);
  return counts ? counts.slice(0, c).reduce((a, n) => a + n, 0) : null;
}

/** The counts of a list entry cut by record: counts[i] the items of chunk i, each a positive integer, one per chunk; null otherwise. */
export function countsOf(entry) {
  const c = entry?.counts;
  return Array.isArray(c) && isChunked(entry) && c.length === entry.chunks.length && c.every(n => Number.isInteger(n) && n >= 1) ? c : null;
}

/** FNV-1a, 32 bits, over the UTF-8 bytes of `text` (a lone surrogate as U+FFFD, as TextEncoder does). Answers an unsigned integer. */
export function fnv1a32(text) {
  let h = 0x811c9dc5;
  const byte = b => { h = Math.imul(h ^ b, 16777619); };
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xD800 && c < 0xDC00 && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xFC00) === 0xDC00) c = 0x10000 + ((c - 0xD800) << 10) + (text.charCodeAt(++i) - 0xDC00);
    else if (c >= 0xD800 && c < 0xE000) c = 0xFFFD;
    if (c < 0x80) byte(c);
    else if (c < 0x800) { byte(0xC0 | (c >> 6)); byte(0x80 | (c & 63)); }
    else if (c < 0x10000) { byte(0xE0 | (c >> 12)); byte(0x80 | ((c >> 6) & 63)); byte(0x80 | (c & 63)); }
    else { byte(0xF0 | (c >> 18)); byte(0x80 | ((c >> 12) & 63)); byte(0x80 | ((c >> 6) & 63)); byte(0x80 | (c & 63)); }
  }
  return h >>> 0;
}

const SPAN = 4294967296;
/** The key that chooses whether a list item ends a chunk (format 4): the item's `id` when it is a non-empty string, else its JSON text. */
const itemKey = (item, text) => (item && typeof item === 'object' && !Array.isArray(item) && typeof item.id === 'string' && item.id !== '' ? item.id : text);
/**
 * The chunk ends of a list cut by record (format 4): ends[c] is one past chunk c's last item. Item i ends a chunk when the chunk holds
 * at least min = floor(per / 4) items and fnv1a32(key(i)) < floor(2^32 / (per - min)), or when it holds 4·per items; the last item ends
 * the last chunk (a chunk holds about per items on average). Whether an item ends a
 * chunk depends on its key and on the chunk's start alone, so an item inserted, removed or edited moves the ends of its own chunk (and,
 * past a forced end, up to the next chosen one), never those of the chunks before it, and the chunks after it keep their items.
 */
export function cutEnds(n, key, per) {
  const min = per >> 2, lim = Math.floor(SPAN / (per - min)), max = 4 * per, ends = [];
  let start = 0;
  for (let i = 0; i < n; i++) {
    const held = i + 1 - start;
    if (held >= max || (held >= min && fnv1a32(key(i)) < lim)) { ends.push(i + 1); start = i + 1; }
  }
  if (start < n) ends.push(n);
  return ends;
}
/** The chunk ends of a list value cut by record with this per (cutEnds); an item without an id is stringified for its key. */
export const listEnds = (value, per) => cutEnds(value.length, i => {
  const x = value[i];
  return x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string' && x.id !== '' ? x.id : JSON.stringify(x) ?? 'null';
}, per);
/** The `$sections` entry of chunkSection's (or chunkPart's) split with its chunks ([[sha256, bytes]]): the one shape every writer names. */
export const entryOf = (c, chunks) => (c.kind === 'map' ? { kind: c.kind, buckets: c.buckets, chunks }
  : c.kind === 'nest' ? { kind: c.kind, key: c.key, buckets: c.buckets, chunks }
  : c.by === 'id' ? { kind: c.kind, by: 'id', per: c.per, counts: c.counts, chunks } : { kind: c.kind, per: c.per, chunks });
export const validPer = per => Number.isInteger(per) && per >= 1;
export const pow2 = b => Number.isInteger(b) && b >= 1 && (b & (b - 1)) === 0;
export const plainMap = v => !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.toJSON !== 'function';
// the chunk of a sorted ends list an index is in (binary search); ends.length when past the end
export const chunkAt = (ends, i) => { let lo = 0, hi = ends.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ends[m] > i) hi = m; else lo = m + 1; } return lo; };
/** The member a map section nests by (format 4): the key whose `"key":value` text is the longest (the first such), when its value is a
 *  map and that text is at least 3/4 of the section's; else null. `pieces` are piecesOf's for the section. */
function nestKey(value, { pieces, total }) {
  let best = null, len = -1;
  for (const [key, piece] of pieces) if (piece.length > len) { best = key; len = piece.length; }
  return best !== null && 4 * len >= 3 * total && plainMap(value[best]) ? best : null;
}
// a nest's chunk texts: chunk 0 the section's members in order with K's bucket 0, chunk i > 0 {"K": bucket i}; `wanted` as chunkTextsAt's
function nestTexts(value, key, b, wanted) {
  if (wanted && !wanted.size) return new Array(b).fill(undefined);
  const inner = value[key], groups = new Array(b), K = JSON.stringify(key);
  for (let i = 0; i < b; i++) if (!wanted || wanted.has(i)) groups[i] = [];
  for (const k of Object.keys(inner)) {
    const g = groups[fnv1a32(k) % b];
    if (g) member(g, k, inner[k]);
  }
  return Array.from(groups, (g, i) => {
    if (!g) return undefined;
    if (i) return wrapped(g, `{${K}:{`, '}}');
    // chunk 0: the section's members in order, the nest's bucket in its place (its members spliced in, so the bucket is not made apart)
    const out = [];
    for (const k of Object.keys(value)) {
      if (k !== key) { member(out, k, value[k]); continue; }
      if (out.length) out.push(',');
      out.push(K, ':', '{');
      for (const x of g) out.push(x);
      out.push('}');
    }
    return wrapped(out, '{', '}');
  });
}
// The chunk texts are one join of their members (`"key":json`, a list's items' JSON), the brackets added to the first and the last: no
// copy of the whole chunk before the join (29 Nov 2026: the save's idle check made about 1.3 GB a round on Sham, 0.85 GB after;
// the same speed). member(parts, key, value) appends `,` (after the first) and `"key"`, `:`, the JSON.
function member(parts, k, v) {
  const t = JSON.stringify(v);
  if (t === undefined) return;
  if (parts.length) parts.push(',');
  parts.push(JSON.stringify(k), ':', t);
}
// open + parts (their commas already in them) + close; empty: open + close (`{}`, `[]`). Writes into parts.
function wrapped(parts, open, close) {
  if (!parts.length) return open + close;
  parts[0] = open + parts[0];
  parts[parts.length - 1] += close;
  return parts.join('');
}
/** The first key of a map chunk's text (chunkTextsAt's `{"key":…}`), as Object.keys(JSON.parse(text))[0] gives it without parsing the chunk;
 *  undefined for `{}`. The texts list their keys in Object.keys order, which a parse keeps. */
export function firstKey(text) {
  if (typeof text !== 'string' || text[0] !== '{' || text[1] !== '"') return text === '{}' ? undefined : Object.keys(JSON.parse(text))[0];
  let i = 2;
  while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
  return JSON.parse(text.slice(1, i + 1));
}
// a list chunk's text: `[` + the items' JSON (null for none) + `]`
function listText(value, from, to) {
  const parts = [];
  for (let i = from; i < to; i++) { if (i > from) parts.push(','); parts.push(JSON.stringify(value[i]) ?? 'null'); }
  return wrapped(parts, '[', ']');
}

export const kindOf = value => (Array.isArray(value) ? 'list' : value && typeof value === 'object' ? 'map' : null);
// The bounds, in integers (Rust does the same arithmetic): the average chunk total / chunks is out of [CHUNK_TARGET/4, 4·CHUNK_TARGET].
const outOfBounds = (total, chunks) => total > 4 * CHUNK_TARGET * chunks || 4 * total < CHUNK_TARGET * chunks;

/**
 * A map or list section stringified one key or item at a time: { kind, pieces, total }, `pieces` a map's [key, `"key":value`] in
 * Object.keys order or a list's item texts, `total` the string length of the whole text. Null for anything else, or a value with toJSON
 * (its text is not its pieces'). A map's piece of an undefined value is left out and a list's undefined item (or hole) is `null`, as
 * JSON.stringify does.
 */
function piecesOf(value) {
  const kind = kindOf(value);
  if (!kind || typeof value.toJSON === 'function') return null;
  const pieces = [];
  let total = 2;
  if (kind === 'map') {
    for (const key of Object.keys(value)) {
      const t = JSON.stringify(value[key]);
      if (t === undefined) continue;
      const piece = `${JSON.stringify(key)}:${t}`;
      pieces.push([key, piece]);
      total += piece.length;
    }
  } else {
    for (let i = 0; i < value.length; i++) { const t = JSON.stringify(value[i]) ?? 'null'; pieces.push(t); total += t.length; }
  }
  return { kind, pieces, total: total + Math.max(0, pieces.length - 1), value };
}
/** The whole text of piecesOf's pieces: JSON.stringify of the value. */
const wholeText = ({ kind, pieces }) => (kind === 'map' ? `{${pieces.map(p => p[1]).join(',')}}` : `[${pieces.join(',')}]`);

function chunksOf(p, prev, format = CHUNKED) {
  const { kind, pieces, total, value } = p, T = CHUNK_TARGET;
  const nest = format >= BY_ID && kind === 'map' ? nestKey(value, p) : null;
  if (nest !== null) {
    // format 4: the member that holds the section, by its keys (prev's buckets kept while in bounds, from a map or a nest alike)
    let buckets = (prev?.kind === 'map' || prev?.kind === 'nest') && pow2(prev.buckets) ? prev.buckets : 0;
    if (!buckets || outOfBounds(total, buckets)) for (buckets = 1; total > T * buckets;) buckets *= 2;
    return { kind: 'nest', key: nest, buckets, texts: nestTexts(value, nest, buckets, null) };
  }
  if (kind === 'map') {
    let buckets = prev?.kind === 'map' && Number.isInteger(prev.buckets) && prev.buckets > 0 && (prev.buckets & (prev.buckets - 1)) === 0 ? prev.buckets : 0;
    if (!buckets || outOfBounds(total, buckets)) for (buckets = 1; total > T * buckets;) buckets *= 2;
    const groups = Array.from({ length: buckets }, () => []);
    for (const [key, piece] of pieces) groups[fnv1a32(key) % buckets].push(piece);
    return { kind, buckets, texts: groups.map(g => `{${g.join(',')}}`) };
  }
  const n = pieces.length, chunks = per => Math.floor((n + per - 1) / per);
  let per = prev?.kind === 'list' && Number.isInteger(prev.per) && prev.per > 0 ? prev.per : 0;
  if (format >= BY_ID) {
    // format 4: cut where the records choose (prev's per, by position or by record, kept while the average chunk is in bounds)
    const key = i => itemKey(value[i], pieces[i]);
    let ends = per ? cutEnds(n, key, per) : null;
    if (!per || outOfBounds(total, ends.length)) ends = cutEnds(n, key, per = Math.max(1, Math.floor((2 * n * T + total) / (2 * total))));
    const texts = [], counts = [];
    for (let c = 0, s = 0; c < ends.length; s = ends[c++]) { texts.push(`[${pieces.slice(s, ends[c]).join(',')}]`); counts.push(ends[c] - s); }
    return { kind, by: 'id', per, counts, texts };
  }
  // fresh: n·T / total rounded half up, at least 1, in integers
  if (!per || outOfBounds(total, chunks(per))) per = Math.max(1, Math.floor((2 * n * T + total) / (2 * total)));
  const texts = [];
  for (let i = 0; i < n; i += per) texts.push(`[${pieces.slice(i, i + per).join(',')}]`);
  return { kind, per, texts };
}

/**
 * The chunks of a section of format 3: { kind: 'map', buckets, texts } or { kind: 'list', per, texts }, `texts` the chunks' JSON texts
 * in order; null when the value is not an object or an array, or its text is under CHUNK_MIN. Every size is the JSON text's string
 * length in UTF-16 units (Rust: `encode_utf16().count()`), as the SECTION_MIN threshold is.
 * `prev` is the section's entry in the head being replaced: its `buckets` or `per` is kept while the average chunk, total / chunks, is
 * within [CHUNK_TARGET/4, 4·CHUNK_TARGET] (integers: not total > 4·T·chunks, not 4·total < T·chunks); else the section is split again:
 * buckets the least power of two with total <= T·buckets; per = max(1, floor((2·n·T + total) / (2·total))).
 * A map key goes to bucket fnv1a32(key) % buckets. Key order (Ruling 4): within a chunk, keys are in JS's own property order, which is
 * the only order a plain object keeps: first the array-index keys (canonical decimal integers 0 to 2^32-2, no leading zero, no sign) in
 * ascending numeric order, then every other key in the section's insertion order. A joined map has the same order over all its keys.
 * A chunk's text is what JSON.stringify gives for its keys or items.
 */
export function chunkSection(value, prev = null, format = CHUNKED) {
  const p = piecesOf(value);
  return p && p.total >= CHUNK_MIN ? chunksOf(p, prev, format) : null;
}

/**
 * The chunk texts `value` has when split exactly as `entry` (a chunked `$sections` entry) says: its kind and its buckets or per, never
 * split again. What a writer of that entry wrote for this value, for a reader recovering a missing chunk from a copy (the caller takes
 * chunk i by index: a list copy taken before an append still holds the earlier chunks, Ruling 5). Null when the value is not of the
 * entry's kind, or its size is not one a writer makes: a map's buckets a power of two equal to the number of chunks (a damaged head never
 * sizes the split), a list's per an integer of 1 or more (a list split makes at most n chunks). project_file.rs chunk_texts_of is the same rule.
 */
export function chunkTexts(value, entry) {
  if (isChunked(entry) && (entry.kind === 'nest' || entry.by === 'id')) {
    // format 4: split again from the copy's own keys, with the entry's per or buckets (a nest's buckets equal to its chunks)
    if (entry.kind === 'nest' && !(pow2(entry.buckets) && entry.buckets === entry.chunks.length && typeof entry.key === 'string')) return null;
    if (entry.kind === 'list' && !(validPer(entry.per) && countsOf(entry))) return null;
    return chunkTextsAt(value, entry)?.texts ?? null;
  }
  const p = isChunked(entry) ? piecesOf(value) : null;
  if (!p || p.kind !== entry.kind) return null;
  const n = entry.chunks.length;
  if (p.kind === 'map') {
    const b = entry.buckets;
    if (!Number.isInteger(b) || b < 1 || b !== n || (b & (b - 1)) !== 0) return null;
    const groups = Array.from({ length: b }, () => []);
    for (const [key, piece] of p.pieces) groups[fnv1a32(key) % b].push(piece);
    return groups.map(g => `{${g.join(',')}}`);
  }
  const per = entry.per;
  if (!Number.isInteger(per) || per < 1) return null;
  const texts = [];
  for (let i = 0; i < p.pieces.length; i += per) texts.push(`[${p.pieces.slice(i, i + per).join(',')}]`);
  return texts;
}

/**
 * Some chunks of `value` split as `layout` says ({ kind: 'map', buckets } or { kind: 'list', per }; never split again): { count, texts },
 * `count` the chunks the value has in that split and `texts[i]` chunk i's JSON text (chunkSection's) where `wanted` (a Set of indexes;
 * null: every chunk) has i, else undefined. Null when the value is not of the layout's kind, has toJSON, or the size is not one a writer
 * makes. For the store's save (store.mjs): only the chunks its edits touched are stringified; a map's keys are each hashed to find them.
 */
export function chunkTextsAt(value, layout, wanted = null, ends = null) {
  const kind = kindOf(value);
  if (layout?.kind === 'nest') {
    // a nest: the member it is keyed by must still be a map
    const b = layout.buckets;
    if (kind !== 'map' || typeof value.toJSON === 'function' || !pow2(b) || typeof layout.key !== 'string' || !Object.hasOwn(value, layout.key) || !plainMap(value[layout.key])) return null;
    return { count: b, texts: nestTexts(value, layout.key, b, wanted) };
  }
  if (!kind || kind !== layout?.kind || typeof value.toJSON === 'function') return null;
  if (kind === 'list' && layout.by === 'id') {
    // cut by record: the ends come from the value's own keys (`ends`, when the caller has them: listEnds of this value and per)
    if (!validPer(layout.per)) return null;
    const e = ends || listEnds(value, layout.per), texts = new Array(e.length).fill(undefined);
    for (let c = 0, s = 0; c < e.length; s = e[c++]) {
      if (wanted && !wanted.has(c)) continue;
      texts[c] = listText(value, s, e[c]);
    }
    return { count: e.length, texts };
  }
  if (kind === 'map') {
    const b = layout.buckets;
    if (!Number.isInteger(b) || b < 1 || (b & (b - 1)) !== 0) return null;
    if (wanted && !wanted.size) return { count: b, texts: new Array(b).fill(undefined) };   // nothing wanted: no key hashed (row 3)
    const groups = new Array(b);
    for (let i = 0; i < b; i++) if (!wanted || wanted.has(i)) groups[i] = [];
    for (const key of Object.keys(value)) {
      const g = groups[fnv1a32(key) % b];
      if (g) member(g, key, value[key]);
    }
    return { count: b, texts: Array.from(groups, g => (g ? wrapped(g, '{', '}') : undefined)) };
  }
  const per = layout.per;
  if (!Number.isInteger(per) || per < 1) return null;
  const n = value.length, count = Math.floor((n + per - 1) / per), texts = new Array(count).fill(undefined);
  for (let c = 0; c < count; c++) {
    if (wanted && !wanted.has(c)) continue;
    texts[c] = listText(value, c * per, Math.min(n, (c + 1) * per));
  }
  return { count, texts };
}

/**
 * Whether chunks of these text lengths (UTF-16, in order) keep their split: chunkSection would split the joined value the same way (its
 * whole text CHUNK_MIN or more, its average chunk in bounds). The whole text's length is worked out from the chunks' (each `{…}` or `[…]`;
 * a map's empty bucket is `{}`), so no text is made.
 */
export function keepsSplit(lens) {
  let sum = 0, full = 0;
  for (const n of lens) { sum += n; if (n > 2) full++; }
  const total = full ? sum - 2 * lens.length + full + 1 : 2;
  return total >= CHUNK_MIN && !outOfBounds(total, lens.length);
}

/**
 * The store's part for a chunked section's save (store.mjs): { kind, buckets | per, texts, from }, `texts[i]` chunk i's text where it
 * moved from `base` ({ entry, chunks: [text | [hash, length]], loaded? }, what the store last read or wrote; `hash` its text hash), null
 * where it is the base's chunk (named as `from`, the entry the base is of, says it). `mark` says which chunks an update touched: 'all',
 * or { all, keys (a map's keys, a list's indexes), from (a list's first index whose length changed) }; none: no chunk is made. Only those
 * are stringified. Without a base every chunk is made in the split `entry` (the head's) says; a base made from a read (`loaded`: the
 * project normalized, not the text on disk) hands every chunk once, and the backend writes those whose hash is not the head's, as format
 * 2 does with a whole section. A section that would be split again (keepsSplit) or is no longer of its kind is its whole text.
 */
export function chunkPart(value, mark, base, entry, hash) {
  const layout = base?.entry || entry;
  if (!layout) return JSON.stringify(value);
  const list = layout.kind === 'list', sendAll = !!base?.loaded, byId = list && layout.by === 'id', nest = layout.kind === 'nest';
  // an update that touched nothing here (no mark) of a list as long as its base: the base's ends, not listEnds (queue row 3, 15 Nov 2026:
  // Sham's `merged`, 390 entries without an id, was stringified whole at every save to find them). A change made outside update() is
  // the store's idle check's to find (store.mjs, L2), as it is for a map or a list by position.
  const baseCounts = byId && base && !sendAll && !mark ? countsOf(layout) : null;
  const quiet = !!baseCounts && baseCounts.length === base.chunks.length && Array.isArray(value) && validPer(layout.per) && baseCounts.reduce((a, n) => a + n, 0) === value.length;
  let upTo = 0;
  const ends = quiet ? baseCounts.map(n => (upTo += n))
    : byId && Array.isArray(value) && validPer(layout.per) ? listEnds(value, layout.per) : null;
  let wanted = null;
  if (base && !sendAll && mark !== 'all' && !mark?.all && byId) {
    // cut by record: a chunk is made when an index it holds was touched, it holds an index at or past `from` (the list's length moved
    // there), or its items are not the base's (its start or end moved: an item came or went before it, or a key moved an end)
    const counts = countsOf(layout);
    wanted = new Set();
    if (!ends || !counts || counts.length !== base.chunks.length) wanted = null;
    else {
      if (mark) for (const key of mark.keys) if (key < value.length) wanted.add(chunkAt(ends, key));
      const from = mark ? mark.from : Infinity;
      for (let c = 0, s = 0, was = 0; c < ends.length; s = ends[c], was += counts[c] ?? 0, c++)
        if (c >= counts.length || was !== s || was + counts[c] !== ends[c] || ends[c] > from) wanted.add(c);
    }
  } else if (base && !sendAll && mark !== 'all' && !mark?.all && nest) {
    // a nest: a change under its key reaches buckets the store does not track (one level deep): every chunk is made and compared; a
    // change to another member, chunk 0 alone; no change, none (as a map: an untouched nest was stringified whole at every save and its
    // texts held as the base, 8.2 MB on Sham, until the step B clone proof)
    wanted = !mark ? new Set() : [...mark.keys].includes(layout.key) ? null : new Set([0]);
  } else if (base && !sendAll && mark !== 'all' && !mark?.all) {
    wanted = new Set();
    const count = base.chunks.length, now = list && Array.isArray(value) ? Math.ceil(value.length / layout.per) : count;
    if (mark) for (const key of mark.keys) wanted.add(list ? Math.floor(key / layout.per) : fnv1a32(key) % layout.buckets);
    if (list) {
      // a list whose length moved: from its first changed index (or, untold, the last chunk both lengths have) to its end
      const from = Math.min(mark ? mark.from : Infinity, now === count ? Infinity : (Math.min(now, count) - 1) * layout.per);
      if (from < Infinity) for (let c = Math.max(0, Math.floor(from / layout.per)); c < now; c++) wanted.add(c);
    }
  }
  const r = chunkTextsAt(value, layout, wanted, ends);
  if (!r) return JSON.stringify(value);
  const texts = new Array(r.count), lens = new Array(r.count);
  for (let i = 0; i < r.count; i++) {
    const t = r.texts[i], old = base?.chunks[i];
    if (t === undefined) { texts[i] = null; lens[i] = typeof old === 'string' ? old.length : old[1]; continue; }
    lens[i] = t.length;
    texts[i] = !sendAll && old !== undefined && !(typeof old === 'string' ? t !== old : t.length !== old[1] || hash(t) !== old[0]) ? null : t;
  }
  if (!keepsSplit(lens)) return JSON.stringify(value);
  const shape = byId ? { by: 'id', per: layout.per, counts: ends.map((e, c) => e - (c ? ends[c - 1] : 0)) } : list ? { per: layout.per } : nest ? { key: layout.key, buckets: layout.buckets } : { buckets: layout.buckets };
  return { kind: layout.kind, ...shape, texts, from: base ? base.entry : null };
}

/** Add a parsed map chunk as own, ordinary data properties. A JSON key may be "__proto__". */
export function addMapChunk(map, chunk) {
  for (const key of Object.keys(chunk)) {
    if (key in Object.prototype) Object.defineProperty(map, key, { value: chunk[key], enumerable: true, writable: true, configurable: true });
    else map[key] = chunk[key];
  }
}

/** The value of a chunked section from its entry and its chunks' texts in order (each already checked against its sha256). A map is
 *  built from entries (CreateDataProperty), so a `__proto__` key stays a key. */
export function joinChunks(entry, texts) {
  if (!isChunked(entry) || texts.length !== entry.chunks.length) throw new Error('A chunked section does not have the chunks its entry names');
  if (entry.kind === 'list') return texts.flatMap(t => JSON.parse(t));
  if (entry.kind === 'map') {
    const map = {};
    for (const text of texts) addMapChunk(map, JSON.parse(text));
    return map;
  }
  if (entry.kind === 'nest') return joinNest(texts.map(t => JSON.parse(t)), entry.key);
  throw new Error(`A chunked section of an unknown kind: ${entry.kind}`);
}

/** A chunked section's JSON text from its chunks' texts in order: a list's or a map's members joined as text (a map's in bucket order), a
 *  nest parsed and joined (joinNest: every chunk names its key, so a text join would keep only the last bucket). */
export function chunksText(entry, texts) {
  if (entry.kind === 'nest') return JSON.stringify(joinNest(texts.map(t => JSON.parse(t)), entry.key));
  const inner = texts.map(c => c.slice(1, -1)).filter(Boolean).join(',');
  return entry.kind === 'list' ? `[${inner}]` : `{${inner}}`;
}

/**
 * A nest's value from its chunks parsed in order: chunk 0 the section, each later chunk { K: bucket } whose members join K's (defined,
 * so a `__proto__` key stays a key). `key` the entry's, or (the history keeps only the kind) the one key of chunk 1, which every later
 * chunk has alone. Throws on any other shape.
 */
export function joinNest(chunks, key = undefined) {
  const bad = () => new Error('A nested chunked section whose chunks are not of its shape');
  if (!chunks.length || !plainMap(chunks[0])) throw bad();
  const K = key ?? (chunks.length > 1 && plainMap(chunks[1]) ? Object.keys(chunks[1])[0] : undefined);
  const out = chunks[0], inner = typeof K === 'string' && Object.hasOwn(out, K) ? out[K] : undefined;
  if (!plainMap(inner)) throw bad();
  for (let i = 1; i < chunks.length; i++) {
    const c = chunks[i], ks = plainMap(c) ? Object.keys(c) : [];
    if (ks.length !== 1 || ks[0] !== K || !plainMap(c[K])) throw bad();
    for (const [k, v] of Object.entries(c[K])) Object.defineProperty(inner, k, { value: v, writable: true, enumerable: true, configurable: true });
  }
  return out;
}

/** Every file a head names: [{ name, file, sha256, bytes }], with `index` for a chunk (none for a format-1 head). */
export function namedFiles(head) {
  return namedSections(head).flatMap(e => (isChunked(e)
    ? e.chunks.map(([sha256, bytes], index) => ({ name: e.name, index, file: chunkFile(e.name, index, sha256), sha256, bytes }))
    : [{ name: e.name, file: e.file, sha256: e.sha256, bytes: e.bytes }]));
}

/**
 * Splits a project into its head and its large sections (splitParts over the project stringified one key at a time). `state` is not
 * changed. `format` is the head's (WRITE_FORMAT unless given); from format 3 a section of CHUNK_MIN or more is chunked (chunkSection),
 * keeping the buckets or per of its entry in `previous`, the head this one replaces (on disk, or the last written). Answers { head,
 * headText, sections: [{ name, text, sha256, file, bytes }] (the whole-file sections), files: [{ file, text, sha }] (every file the head
 * names: the sections' and the chunks'), app: a format-8 head's app parts (splitParts), else null }.
 */
export function splitProject(state, hash, { format = WRITE_FORMAT, previous = null, reuse = null, absent = null } = {}) {
  // `reuse` ({ entries, papers }, tools/section-reuse.mjs reusedEntries; the writer proves the values are the head's: tools/project-file.mjs
  // reusableHead): those $sections entries are taken as they are, unstringified, and listed in `reused` (the files they name)
  // at format 8 an app key is never reused from the head before: it leaves the head for app.json (a settings or autoSync big enough to be a
  // section file of its own was named again in the head, and the app part kept in the history; ASD rehearsal, 5 Dec 2026)
  const appFirst = appApart(layoutFormat(format, state?.dataLayout === undefined ? undefined : JSON.stringify(state.dataLayout)));
  const kept_ = reuse ? (appFirst ? { ...reuse, entries: Object.fromEntries(Object.entries(reuse.entries || {}).filter(([k]) => !APP_SET.has(k))) } : reuse) : { entries: {}, papers: false };
  const kept = new Map(), papers = kept_.papers ? undefined : Array.isArray(state?.papers) ? stripAbstracts(state.papers, kept).papers : state?.papers;
  const before = previous?.$sections && typeof previous.$sections === 'object' ? previous.$sections : {};
  const chunked = { ...kept_.entries }, chunkFiles = [];
  const text = (name, value) => {
    // format 3: a map or list is stringified once, in pieces; its whole text, when not chunked, is the pieces joined
    const p = format >= CHUNKED ? piecesOf(value) : null;
    if (!p) return JSON.stringify(value);
    if (p.total < CHUNK_MIN) return wholeText(p);
    const c = chunksOf(p, before[name], format);
    const chunks = c.texts.map((ct, i) => { const sha = hash(ct); chunkFiles.push({ file: chunkFile(name, i, sha), text: ct, sha }); return [sha, utf8Length(ct)]; });
    chunked[name] = entryOf(c, chunks);
    return undefined;
  };
  const abstracts = kept_.papers ? null : text(ABSTRACTS, Object.fromEntries(kept)) ?? null;
  const appBound = appApart(layoutFormat(format, state?.dataLayout === undefined ? undefined : JSON.stringify(state.dataLayout)));
  // an app key is stringified plainly, never chunked: it goes to app.json at format 8 (splitParts `app`)
  const parts = Object.entries(state || {}).map(([key, value]) => [key, SKIP.has(key) || Object.hasOwn(kept_.entries, key) ? undefined : appBound && APP_SET.has(key) ? JSON.stringify(value) : text(key, key === 'papers' ? papers : value)]);
  const { headText, sections, app } = splitParts(parts, abstracts, (name, t) => ({ sha256: hash(t), bytes: utf8Length(t) }), { format, chunked, absent });
  const files = [...sections.map(s => ({ file: s.file, text: s.text, sha: s.sha256 })), ...chunkFiles];
  const reused = new Set(Object.entries(kept_.entries).flatMap(([name, e]) => (isChunked(e) ? e.chunks.map(([h], i) => chunkFile(name, i, h)) : [e.file])));
  return { head: JSON.parse(headText), headText, sections, files, reused, app };
}


/**
 * The text a section of this name has in the joined project `state` (a copy kept before a change, the day's copy): what a writer would put
 * in its file. `$abstracts` from the records' abstracts, `papers` without them; undefined when `state` has no such key. For a reader that
 * finds a named file missing (tools/project-file.mjs, lib/section-files.mjs): the text is the section's when its hash is the one named.
 */
export function sectionTextOf(state, name) {
  const v = sectionValueOf(state, name);
  return v === undefined ? undefined : JSON.stringify(v);
}
/** The value whose text sectionTextOf answers (a chunked section's, for chunkTexts); undefined when `state` has no such key. */
export function sectionValueOf(state, name) {
  if (!state || typeof state !== 'object') return undefined;
  if (name === ABSTRACTS || name === 'papers') {
    if (!Array.isArray(state.papers)) return undefined;
    const kept = new Map(), papers = stripAbstracts(state.papers, kept).papers;
    return name === 'papers' ? papers : Object.fromEntries(kept);
  }
  return name in state ? state[name] : undefined;
}

/** Whether a top-level section of this JSON text goes to a file of its own in a head of `format` (`$abstracts` always does). */
export const isSection = (name, text, format = 2) => name === ABSTRACTS || text.length >= (format >= CHUNKED ? SECTION_MIN_3 : SECTION_MIN);

/**
 * splitProject for a project already stringified one top-level key at a time (the app's save, store.mjs sectionParts: `parts` is
 * [[key, JSON text]], the records without their abstracts) and the abstracts: their text ({ id: text }), the `$sections` entry of a file
 * already written ({ file, sha256, bytes }: named as it is, not in `sections`), or null or '' for none. The caller hashes: `meta(name,
 * text)` answers { sha256, bytes } and is asked only for the sections. Nothing is stringified again; the head comes out as text.
 * `format` is the head's (WRITE_FORMAT unless given); `chunked` ({ name: entry }) holds the `$sections` entries of chunked sections, whose
 * chunk files the caller writes: such a key's text in `parts` is not read, and `abstracts` may also be a chunked entry.
 * `absent`: lib/empty-sections.mjs.
 * Answers { headText, sections: [{ name, text, sha256, file, bytes }], app }, the head and sections splitProject makes; `app`, for a format-8
 * head, the app parts left out of it ([[key, text]], appText makes app.json of them), else null.
 */
export function splitParts(parts, abstracts, meta, { format = WRITE_FORMAT, chunked = {}, absent = null } = {}) {
  const sections = [], inline = [], named = {};
  const add = (name, text) => {
    const { sha256, bytes } = meta(name, text), file = sectionFile(name, sha256);
    sections.push({ name, text, sha256, file, bytes });
    named[name] = { file, sha256, bytes };
  };
  if (Object.hasOwn(chunked, ABSTRACTS)) named[ABSTRACTS] = chunked[ABSTRACTS];
  else if (typeof abstracts === 'string' && abstracts) add(ABSTRACTS, abstracts);
  else if (isChunked(abstracts)) named[ABSTRACTS] = abstracts;
  else if (abstracts && typeof abstracts === 'object') named[ABSTRACTS] = { file: abstracts.file, sha256: abstracts.sha256, bytes: abstracts.bytes };
  const headFormat = layoutFormat(format, parts.find(([k]) => k === 'dataLayout')?.[1]), app = appApart(headFormat) ? [] : null;
  for (const [key, text] of parts) {
    if (SKIP.has(key)) continue;
    if (app && key === 'settings' && typeof text === 'string') {
      // split: the app part to app.json, the research part on in the head (and the history)
      let v;
      try { v = JSON.parse(text); } catch { v = undefined; }
      if (plainObject(v)) {
        const [data, own] = splitSettings(v);
        app.push([key, JSON.stringify(own)]);
        const t = JSON.stringify(data);
        if (isSection(key, t, format)) add(key, t); else inline.push(`${JSON.stringify(key)}:${t}`);
        continue;
      }
    }
    if (app && APP_SET.has(key) && key !== 'settings') { app.push([key, text]); continue; }
    if (Object.hasOwn(chunked, key)) { named[key] = chunked[key]; continue; }
    if (text === undefined) continue;
    if (absent?.get(key) === text) continue;
    // a null text: a section file already written, which `meta` knows (store.mjs dirtyParts; lib/section-files.mjs putSections)
    if (text === null || isSection(key, text, format)) add(key, text); else inline.push(`${JSON.stringify(key)}:${text}`);
  }
  inline.push(`"format":${headFormat}`, `"$sections":${JSON.stringify(named)}`);
  return { headText: `{${inline.join(',')}}`, sections, app };
}

/** The sections a head names: [{ name, file, sha256, bytes }], or for a chunked one [{ name, ...entryOf }] (kind, buckets | per, and a
 *  format-4 entry's by and counts or key: every field its split needs, or a save would name chunks cut by record as cut by position;
 *  none for a format-1 head). namedFiles lists the files. */
export function namedSections(head) {
  const s = head?.$sections;
  return s && typeof s === 'object' ? Object.entries(s).map(([name, e]) => (isChunked(e)
    ? { name, ...entryOf(e, e.chunks) }
    : { name, file: e.file, sha256: e.sha256, bytes: e.bytes })) : [];
}

/**
 * What the history records of a head of format 3 (lib/vcs.mjs, src-tauri/src/history.rs head_pieces, the same rule): the project as the
 * file keeps it, one piece per key. Each key inline in the head is a piece with its JSON `text` (`format` and `$sections` are not); each
 * named section is one piece by the head's `sha256` and `file`, and each chunk of a chunked section one piece `NAME.I` with its `sha`,
 * `file`, `kind`, `index` and `entry`. `papers` is the records without their abstracts and `$abstracts` its own section, as in the file,
 * so a piece is read only when its hash moved and nothing is joined. Throws for a chunked entry whose kind is not map, list or nest. Answers [{ key, name, text? , sha?, file?, kind?, index?, entry? }].
 */
export function headPieces(head) {
  const out = [];
  for (const k of Object.keys(head || {})) if (!SKIP.has(k)) out.push({ key: k, name: k, text: JSON.stringify(head[k]) ?? 'null' });
  for (const e of namedSections(head)) {
    if (e.name in head) continue;
    if (!isChunked(e)) { out.push({ key: e.name, name: e.name, sha: e.sha256, file: e.file }); continue; }
    // a chunked entry of no kind a writer makes (a damaged head): refused, as the joined read refuses it (joinChunks)
    if (e.kind !== 'map' && e.kind !== 'list' && e.kind !== 'nest') throw new Error(`A chunked section of an unknown kind: ${e.name}`);
    e.chunks.forEach((c, index) => {
      const sha = Array.isArray(c) && typeof c[0] === 'string' ? c[0] : '';
      out.push({ key: `${e.name}.${index}`, name: e.name, index, sha, kind: e.kind, file: chunkFile(e.name, index, sha), entry: e });
    });
  }
  return out;
}

/**
 * What each top-level key a head keeps as a section file is read from, as a text that changes whenever the key's joined value can: the
 * section's sha256, and for `papers` its sha256 and `$abstracts`'s joined by `+` (the abstracts go back on the records). A key inline in
 * the head has none, and neither has `papers` in a head that names no `$abstracts` (an old sidecar's abstracts go on them), nor yet a
 * chunked section (format 3: the history by chunk is its own rule). The history
 * (lib/vcs.mjs, src-tauri/src/history.rs) reads again only a key whose source moved since its last commit. Answers { key: source }.
 */
export function sectionSources(head) {
  const named = new Map(namedSections(head).map(e => [e.name, e])), out = {};
  const abstracts = named.get(ABSTRACTS)?.sha256;
  for (const [name, e] of named) {
    if (name === ABSTRACTS || name in head || typeof e.sha256 !== 'string') continue;
    if (name !== 'papers') out[name] = e.sha256;
    else if (typeof abstracts === 'string') out[name] = `${e.sha256}+${abstracts}`;
  }
  return out;
}

/**
 * The project from a head and the text of its sections ({ name: JSON text }, and for a chunked section each chunk's text by its file,
 * { [chunkFile]: JSON text }; a chunked section missing a chunk is left out, as a section missing its text is). A section inline in the
 * head wins; `$abstracts` is put back on the records (also when the head does not name it: a format-1 sidecar's abstracts, as JSON, go
 * in the same way). The head is not changed. A format-1 head joins as itself.
 */
export function joinProject(head, texts = {}) {
  const state = { ...head };
  delete state.$sections;
  if (typeof state.format === 'number' && state.format >= 2) delete state.format;
  const chunksOf = e => {
    const t = e.chunks.map(([sha], i) => texts[chunkFile(e.name, i, sha)]);
    return t.every(x => typeof x === 'string') ? joinChunks(e, t) : undefined;
  };
  let abstracts = null;
  for (const e of namedSections(head)) {
    const { name } = e;
    if (name === ABSTRACTS) {
      if (isChunked(e)) try { abstracts = chunksOf(e) ?? null; } catch { /* an unreadable abstracts section adds nothing */ }
      continue;
    }
    if (name in head) continue;
    if (isChunked(e)) { const v = chunksOf(e); if (v !== undefined) state[name] = v; }
    else if (typeof texts[name] === 'string') state[name] = JSON.parse(texts[name]);
  }
  if (abstracts === null && typeof texts[ABSTRACTS] === 'string') {
    try { abstracts = JSON.parse(texts[ABSTRACTS]); } catch { /* an unreadable abstracts section adds nothing */ }
  }
  if (Array.isArray(state.papers) && abstracts && typeof abstracts === 'object') {
    // the records may be the caller's (inline in the head): merge onto copies
    state.papers = state.papers.map(p => (p && typeof p === 'object' ? { ...p } : p));
    mergeAbstracts(state, abstracts);
  }
  return state;
}
