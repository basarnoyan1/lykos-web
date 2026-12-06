// A daily copy as a reference to a commit (F4 v2 of docs/Lykos_Storage_Design_2026-11.md, 14 Nov 2026). A folder with a history keeps
// a day's copy as `project-<day>.ref.json`:
//
//   {"kind":"lykos-backup-ref","v":2,"commit":"<id>","h":"<sha256>","size":<bytes>,"keys":["project","prisma",…]}
//
// Its bytes are the commit's project data joined, `{"<key>":<the section's text at that commit>,…}` in the order of `keys`, and `h` is
// their sha256. `keys` is the copy's own order (the head's when the copy was made, lib/section-files.mjs and project_file.rs join in it);
// a commit records its sections in the order they were first committed, which differs (Sham, 1 Nov: the second key), so a reference
// without it could not be rebuilt to its hash. Storing the joined bytes instead (v1) shared none of their parts with the store: −19 MB
// against −80 MB on Sham (docs/footprint-2026-11.md, "Satellite stores").
//
// The rebuild reads each section through the history's public reader (lib/vcs.mjs `read`), which joins a section kept by chunks and puts
// the abstracts back on the records, as the restore does. Only commitRef writes: a commit of the project's data, when some of it is not
// committed (work queue row 22, the owner, 15 Nov 2026: "only keep changes"; a copy is never stored, the history keeps the state).
import { vcs, isSection, shownAs, keptEntry, DIR } from './vcs.mjs';
import { AUTO_BY } from './vcs-log.mjs';
import { headPieces } from './project-format.mjs';
import { sha256Stream } from './sha256-stream.mjs';
import { nativeOf } from './vcs-native.mjs';
import { lib_timings$timing as timing } from "../boot.mjs";

export const REF_KIND = 'lykos-backup-ref';
const SECTION = '.lykos/project.json#';
const HEX64 = /^[0-9a-f]{64}$/, COMMIT = /^[0-9a-f]{6,64}$/;
const enc = new TextEncoder(), dec = new TextDecoder();

/** The v2 reference `bytes` (or text) hold, checked field by field; null for anything else (a whole copy, a v1 reference, a broken file). */
export function parseRef(bytes) {
  let r;
  try { r = JSON.parse(typeof bytes === 'string' ? bytes : dec.decode(bytes)); } catch { return null; }
  if (!r || typeof r !== 'object' || r.kind !== REF_KIND || r.v !== 2) return null;
  if (typeof r.commit !== 'string' || !COMMIT.test(r.commit) || typeof r.h !== 'string' || !HEX64.test(r.h)) return null;
  if (!Number.isSafeInteger(r.size) || r.size < 2) return null;
  if (!Array.isArray(r.keys) || !r.keys.length || r.keys.some(k => typeof k !== 'string' || !k) || new Set(r.keys).size !== r.keys.length) return null;
  return { kind: REF_KIND, v: 2, commit: r.commit, h: r.h, size: r.size, keys: r.keys };
}

/** Whether a copy the keep rule drops (lib/backup-rule.mjs) may be removed as it is (work queue row 40): a restore point only as a v2
 *  reference (its state is a commit's), any other copy as the rule says. A v1 point or a whole copy before a change stays until a writer
 *  commits its state (tools/backup-refs.mjs evictable); bytes that do not read count as no reference. */
export const mayRemove = (name, bytes) => !String(name).startsWith('project-before-') || (String(name).endsWith('.ref.json') && !!parseRef(bytes));

/** The reference's text, its fields in one order (a reference is compared by its text nowhere, but two writers write the same bytes). */
export const refText = ({ commit, h, size, keys }) => `${JSON.stringify({ kind: REF_KIND, v: 2, commit, h, size, keys })}\n`;

/**
 * The project data of `commit` joined in the order of `keys` (each section's text as the history reads it), or null when a section is not
 * there or its content is not stored. `vcs` is lib/vcs.mjs vcs(folder, …).
 */
export async function joinedAt(vcs, commit, keys) {
  const parts = [enc.encode('{')];
  let size = 2;
  for (let i = 0; i < keys.length; i++) {
    const text = await vcs.read(commit, SECTION + keys[i]);
    if (!text) return null;
    const head = enc.encode(`${i ? ',' : ''}${JSON.stringify(keys[i])}:`);
    parts.push(head, text);
    size += head.length + text.length;
  }
  parts.push(enc.encode('}'));
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/**
 * joinedAt's sha256 and length without its bytes: each section read, hashed in slices of 1 MB with a turn between them (the page stays
 * free; about 0.7 s of hashing for 200 MB) and dropped, so the most held at once is one section rather than the whole project twice.
 */
export async function joinedDigest(vcs, commit, keys) {
  const s = sha256Stream(), SLICE = 1 << 20;
  let size = 0;
  const feed = async b => {
    for (let i = 0; i < b.length; i += SLICE) { s.update(b.subarray(i, i + SLICE)); if (b.length > SLICE) await new Promise(r => setTimeout(r, 0)); }
    size += b.length;
  };
  await feed(enc.encode('{'));
  for (let i = 0; i < keys.length; i++) {
    const text = await vcs.read(commit, SECTION + keys[i]);
    if (!text) return null;
    await feed(enc.encode(`${i ? ',' : ''}${JSON.stringify(keys[i])}:`));
    await feed(text);
  }
  await feed(enc.encode('}'));
  return { h: s.hex(), size };
}

/**
 * The bytes a v2 reference names, rebuilt from the folder's history and checked against its size and hash (`hash`: bytes → hex sha256).
 * Throws with the reason when the commit or a section is missing or the bytes are not the ones named: a reference never restores
 * anything but its own copy.
 */
export async function refBytes(vcs, ref, { hash }) {
  const bytes = await joinedAt(vcs, ref.commit, ref.keys);
  if (!bytes) throw new Error(`commit ${ref.commit.slice(0, 10)} of this copy is not in the folder's history, or a section of it is not stored`);
  if (bytes.length !== ref.size || await hash(bytes) !== ref.h) throw new Error(`commit ${ref.commit.slice(0, 10)} does not rebuild this copy (its hash differs)`);
  return bytes;
}

/**
 * Whether `commit` can hold the state of a whole copy with the sections `keys`, from the entries alone: every key is a section there, and
 * a section kept whole has the hash of the copy's text of it (`sectionHash(key)` → hex sha256; the caller keeps them, a copy is tried
 * against several commits). A section kept by chunks is not decided here (its entry names its chunks); joinedAt decides. Lets a converter
 * skip the commits that differ without reading their content.
 */
export async function mayHold(vcs, commit, keys, sectionHash) {
  for (const k of keys) {
    const e = await vcs.entry(commit, SECTION + k);
    if (!e) return false;
    if (!e.parts && e.h !== await sectionHash(k)) return false;
  }
  return true;
}

/**
 * A copy of the project's data as it is on disk, kept as a reference (the day's copy, a copy before a change), in two steps. commitNow:
 * the project's data is committed when any of it is not (`paths`: the project file only, so no folder file is recorded or graded here), and
 * answers the commit that holds it (`made`: whether one was made, else HEAD held the state). refAt: the reference naming that commit, every
 * section of it in the commit's order, its bytes rebuilt once here, so a reference that is written always rebuilds. A writer that holds a
 * lock commits under it and makes the reference after (the rebuild reads every section). `repo` is lib/vcs.mjs vcs(folder, …); `hash`:
 * bytes → hex sha256. Both throw with the reason; nothing is written but the commit.
 */
export async function commitNow(repo, { by, message }) {
  const made = await repo.commit({ message, by, paths: ['.lykos/project.json'] });
  const commit = made?.id || await repo.head();
  if (!commit) throw new Error('the folder\'s history has no commit to name');
  return { commit, made: !!made };
}
export async function refAt(repo, commit, { hash, bytes: keepBytes = true, digest = null, keys: given = null }) {
  // `keys`: the commit's sections in its order, read by the shell (keepDay), so the page parses no commit of the history
  const keys = given || [...new Set(Object.entries(await repo.manifest(commit)).filter(([p, e]) => e && isSection(p)).map(([p, e]) => shownAs(p, e).slice(SECTION.length)))];
  if (!keys.length) throw new Error(`commit ${commit.slice(0, 10)} holds no project data`);
  const notStored = () => new Error(`commit ${commit.slice(0, 10)} does not rebuild the project (a section of it is not stored)`);
  // `bytes: false` (the day's reference, lib/projects.mjs): the same hash and size from the sections one at a time, never the joined copy
  if (!keepBytes) {
    // `digest(commit, keys)` → { h, size } made elsewhere (the shell, keepDay); the page's own when it throws or names nothing
    const t = performance.now();
    let d = digest && await digest(commit, keys).catch(() => null);
    if (d && HEX64.test(d.h) && Number.isSafeInteger(d.size) && d.size >= 2) timing('backup: day\'s reference hashed by the shell', t);
    else { d = await joinedDigest(repo, commit, keys); timing('backup: day\'s reference hashed on the page', t); }
    if (!d) throw notStored();
    const ref = { kind: REF_KIND, v: 2, commit, h: d.h, size: d.size, keys };
    return { ref, text: refText(ref) };
  }
  const bytes = await joinedAt(repo, commit, keys);
  if (!bytes) throw notStored();
  const ref = { kind: REF_KIND, v: 2, commit, h: await hash(bytes), size: bytes.length, keys };
  return { ref, text: refText(ref), bytes };
}
/**
 * `first()` run in a folder that may have no history yet (work queue row 22, the coordinator, 15 Nov 2026: no copies, ever; a folder with no
 * history gets one, for its backups): where the commit `first()` makes starts the history, automatic recording is set off before it
 * (`.lykos/vcs/settings.json` { auto: false }, lib/vcs-watch.mjs autoOn), so the history records nothing by itself until a person turns that on
 * in History. A setting already there is kept. When `first()` throws, the setting written here is taken back (a later Start history records).
 */
export async function forBackups(f, first) {
  const SETTINGS = `${DIR}/settings.json`, here = async p => !!(await f.stat(p).catch(() => null))?.exists;
  if (await here(`${DIR}/HEAD`)) return first();
  // a file that does not read counts as none (autoOn would read it as on), and its text is put back when the commit fails
  let text = null, was = {};
  if (await here(SETTINGS)) {
    text = dec.decode(await f.read(SETTINGS));
    try { const v = JSON.parse(text); was = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { was = {}; }
  }
  if (Object.hasOwn(was, 'auto')) return first();   // the person's own setting: kept
  for (const d of ['.lykos', DIR]) if (!await here(d)) await f.mkdir(d).catch(e => here(d).then(ok => { if (!ok) throw e; }));
  await f.writeText(SETTINGS, JSON.stringify({ ...was, auto: false }));
  try { return await first(); } catch (err) {
    await f.writeText(SETTINGS, text ?? JSON.stringify(was)).catch(() => {});
    throw err;
  }
}
/** Both steps at once (a writer that holds no lock: the tools). */
export async function commitRef(repo, { hash, by, message }) {
  const { commit, made } = await commitNow(repo, { by, message });
  return { ...await refAt(repo, commit, { hash }), commit, made };
}

/**
 * Whether `commit` records the project's data exactly as the head on disk names it, from hashes alone: every piece of the head (a chunk, a
 * whole section, a key kept in the head; project-format.mjs headPieces, as the history records a format-3 or later folder) is a section entry
 * of the commit with that hash, and the commit has no other. False when that does not decide it (format 1 or 2, a head that does not read).
 * A commit that made nothing (lib/vcs.mjs commit answers null) is no proof by itself: it answers null too when the sections did not read.
 */
export async function holdsHead(repo, commit, f, hash, sections = null) {
  let pieces;
  try { pieces = headPieces(JSON.parse(dec.decode(await f.read('.lykos/project.json')))); } catch { return false; }
  // `sections`: the commit's section entries' hashes as the shell read them ({ path: hash }, keepDay); else from the commit's manifest
  const have = sections ? Object.entries(sections).map(([p, h]) => [p, { h }])
    : Object.entries(await repo.manifest(commit)).filter(([p, e]) => e && isSection(p));
  return piecesHeld(pieces, have, hash);
}
/** holdsHead's rule for pieces already taken from a head (headPieces): `have` ([[path, entry]], a commit's section entries) is exactly
 *  those pieces by hash. False when no piece has a hash (format 1 or 2). */
export async function piecesHeld(pieces, have, hash) {
  if (!pieces.some(p => p.sha)) return false;
  const want = new Map();
  for (const p of pieces) want.set(SECTION + p.key, p.sha || await hash(enc.encode(p.text)));
  return have.length === want.size && have.every(([p, e]) => want.get(p) === e.h);
}
/**
 * Whether every entry (a commit's section entries) is not let go (keptEntry) and reads back as its hash says, as far as that is cheap: a
 * loose object (plain, .gz, or a .parts manifest with its parts, loose or packed: the forms lib/vcs.mjs readObject may take before a pack)
 * is read and checked against its hash; a content kept only in a pack counts by the pack's index when `packWhole(packPath)` (the caller's)
 * answers that the pack's bytes are whole: a pack is written by a repack that checks every content's hash and is named by the hash of its
 * bytes (tools/object-pack.mjs packWriter). A loose form that does not read or match, a pack not shown whole, or a content in neither answers
 * false: the caller then rebuilds the state to decide.
 */
export async function entriesStored(f, entries, hash, { packWhole = null } = {}) {
  let packs = null, indexes = null;
  // the pack whose index names `h` (lib/packs.mjs packReader's order: the indexes by name), as a path in the folder; null when none does
  const packOf = async h => {
    if (!indexes) {
      const P = await import('./packs.mjs');
      let names = [];
      try { names = (await f.list(P.PACKS_DIR)).map(x => (typeof x === 'string' ? x : x.name)).filter(n => n.endsWith('.idx') && P.packName(n)).sort(); } catch { names = []; }
      indexes = [];
      for (const n of names) { try { indexes.push({ pack: `${P.PACKS_DIR}/${n.replace(/\.idx$/, '.pack')}`, idx: P.parseIdx(await f.read(`${P.PACKS_DIR}/${n}`)) }); } catch { /* being written */ } }
    }
    return indexes.find(x => x.idx.find(h))?.pack || null;
  };
  const there = async rel => { try { return !!(await f.stat(rel))?.exists; } catch { return false; } };
  const store = async () => (packs ??= (await import('./packs.mjs')).folderPacks(f, { hash }));
  const gunzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  // a content's loose bytes (plain, .gz, or .parts with every part loose), null when it has no loose form, false when one does not read
  const loose = async (h, parts = true) => {
    const o = `${DIR}/objects/${h.slice(0, 2)}/${h}`;
    try {
      if (await there(o)) return await f.read(o);
      if (await there(`${o}.gz`)) return await gunzip(await f.read(`${o}.gz`));
      if (!await there(`${o}.parts`)) return null;
      const { readManifest, joinParts } = await import('./parts.mjs');
      const m = parts && readManifest(dec.decode(await f.read(`${o}.parts`)));
      if (!m) return false;
      const chunks = [];
      for (const p of m.parts) {
        // a part kept in a pack is read from it (lib/packs.mjs readPacked checks its hash), its delta bases loose or packed
        let c = await loose(p, false);
        if (c === null) { const k = await store(); const get = async (h, d) => (await loose(h, false)) || k.read(h, get, d); c = await k.read(p, get, 0).catch(() => null); }
        if (!c || await hash(c) !== p) return false;
        chunks.push(c);
      }
      return joinParts(chunks, m.size);
    } catch { return false; }
  };
  for (const e of entries) {
    if (!keptEntry(e) || !HEX64.test(e.h)) return false;
    const b = await loose(e.h);
    if (b === false) return false;
    if (b) { if (await hash(b) !== e.h) return false; continue; }
    // kept only in a pack: counted when the pack that the indexes name for it is whole (`packWhole`, the caller's: its bytes against its name)
    const at = await packOf(e.h);
    if (!at || !packWhole || !await packWhole(at)) return false;
  }
  return true;
}
const canonical = v => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : v && typeof v === 'object'
  ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v));

/**
 * The day's copy of a folder (lib/projects.mjs, the day's first save, under its folder lock; a folder with no history gets one, forBackups,
 * and automatic recording off stops no backup): the day's start committed
 * now, before the save writes over it, and the commit checked to hold it (holdsHead; where that does not decide, the commit's state rebuilt
 * and compared with `start()`, the project on disk joined). The reference `refFile` is written once `after()` resolves (the lock released),
 * since its rebuild reads every section. Answers `{ written }`, the promise of that write (in an object: awaiting the answer must not wait
 * for the lock). The recorder may commit in the same moment ("the history moved"): once more, on its history.
 */
/** The day's reference hashed by the shell (src-tauri history.rs ref_digest, in a process of its own), so no section passes through the
 *  page (29 Nov 2026: the page's reads of every section took the window to about 740 MB); null outside the desktop app. */
const shellDigest = f => { const n = nativeOf(f); return n ? (commit, keys) => n.refDigest(commit, keys) : null; };
/** The commit's keys and section hashes from the shell (history.rs ref_sections), checked for shape; null outside the desktop app or
 *  when the shell cannot say (the page then reads the commit's manifest itself). */
async function shellSections(f, commit) {
  const n = nativeOf(f);
  const r = n && await n.refSections(commit).catch(() => null);
  if (!r || !Array.isArray(r.keys) || !r.keys.length || r.keys.some(k => typeof k !== 'string' || !k) || new Set(r.keys).size !== r.keys.length) return null;
  if (!r.sections || typeof r.sections !== 'object' || Object.values(r.sections).some(h => typeof h !== 'string')) return null;
  return r;
}
export async function keepDay(f, refFile, { hash, after, start }) {
  const repo = vcs(f), now = () => commitNow(repo, { by: AUTO_BY, message: 'Project data' });
  let t = performance.now();
  const { commit, made } = await forBackups(f, () => now().catch(err => (/moved/.test(err?.message) ? now() : Promise.reject(err))));
  t = timing('backup: day\'s commit', t);
  let checked = null;
  const spec = await shellSections(f, commit);
  const holds = made || await holdsHead(repo, commit, f, hash, spec?.sections);
  timing(spec ? 'backup: day\'s commit checked by the shell' : 'backup: day\'s commit checked', t);
  if (!holds) {
    checked = await refAt(repo, commit, { hash });
    const disk = await start();
    if (canonical(JSON.parse(dec.decode(checked.bytes))) !== canonical(JSON.parse(typeof disk === 'string' ? disk : dec.decode(disk)))) {
      throw new Error(`the history's newest commit (${commit.slice(0, 10)}) does not hold the project as it is on disk, and it could not be committed`);
    }
  }
  return { written: (async () => { await after(); const t0 = performance.now(), r = checked || await refAt(repo, commit, { hash, bytes: false, digest: shellDigest(f), keys: spec?.keys }); timing('backup: day\'s reference', t0); await f.writeText(refFile, r.text); })() };
}
