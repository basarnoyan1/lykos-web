// What changed since the previous Summary page (plan §4.15j, "A complete summary", item 11). The page being replaced holds its whole snapshot,
// so the comparison reads both snapshots: no digest has to be carried ahead, and a page made before this part is compared as well. Only the
// fields a reader sees are compared (a study's title, values and risk of bias; an output's model and place; the manuscript's sections), so a
// change of the page's own format is not a change of the review. The list is a part of its own (`rv-chg`), put into the page as it is written
// (lib/results-page.mjs writeResultsPage), outside the snapshot: the same data is still the same page.
import { parseDocx } from './docx.mjs';

const str = v => (v == null ? '' : String(v));   // what changed is names and counts: lib/results-page.mjs withChanges
/** A 53-bit hash of a string (cyrb53), as 11 base-36 characters: equal text, equal hash. */
export function hash(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  const t = str(text);
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, '0');
}

const studyText = s => JSON.stringify([s.title, s.year, s.doi, (s.values || []).map(g => [g.group, g.rows.map(r => [r.label, r.text])]), s.rob?.overall ?? null, (s.rob?.rows || []).map(r => [r.label, r.level])]);
const groupText = g => JSON.stringify(g.rows.map(r => [r.label, r.text]));
const outputText = o => JSON.stringify([o.title, o.place?.label || '', o.model?.result?.rows || o.model?.groups || o.model || null]);
const docOf = b64 => (typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(b64, 'base64')) : Uint8Array.from(atob(b64), c => c.charCodeAt(0)));

/** A Word file's sections, by their h1 and h2 headings: { heading: hash of its text }, from its parsed blocks. */
export function sectionHashes(blocks) {
  const out = new Map();
  let head = 'Before the first heading', text = [];
  const end = () => { if (text.length) out.set(out.has(head) ? `${head} (${out.size + 1})` : head, hash(text.join('\n'))); text = []; };
  for (const b of blocks || []) { if (/^h[12]$/.test(b.type) && str(b.text).trim()) { end(); head = str(b.text).trim(); } else text.push(str(b.text)); }
  end();
  return Object.fromEntries(out);
}
/** A Word file's sections as a Map: from the page's copy of the file (base64), or a file beside the page, whose sections the snapshot holds. */
async function sectionsOf(doc) {
  if (typeof doc !== 'string') return new Map(Object.entries(doc?.sections || {}));
  try { return new Map(Object.entries(sectionHashes((await parseDocx(docOf(doc))).blocks))); } catch { return new Map(); }   // a file that does not read: compared whole
}
/** The snapshot's Word files, kept in the page (`files`, base64) or beside it (`beside`, lib/results-page.mjs): [[path, file, same-file key]]. */
const docsOf = s => [
  ...Object.entries(s.files || {}).filter(([k]) => /\.docx$/i.test(k)).map(([k, v]) => [k, v, v]),
  ...Object.entries(s.beside || {}).map(([k, v]) => [k, v, `sha256:${v.sha256}`]),
];

/** What each list gained, lost and changed: { added, removed, changed } of names, in order. */
function diff(was, now) {
  const added = [], removed = [], changed = [];
  for (const [k, v] of now) { if (!was.has(k)) added.push(v.name); else if (was.get(k).h !== v.h) changed.push(v.name); }
  for (const [k, v] of was) if (!now.has(k)) removed.push(v.name);
  return { added, removed, changed };
}
const keyed = (xs, key, name, text) => new Map((xs || []).map(x => [key(x), { name: name(x), h: hash(text(x)) }]));

/**
 * What changed from the snapshot of the page being replaced (`was`, null when there is none) to `now`: { first: true } with no earlier page,
 * else { since (its date), studies, groups, outputs, sections: { added, removed, changed } }. Names only: a study's label, a value group as
 * "label: group", an output's place and title, a manuscript section as "file: heading".
 */
export async function changesSince(was, now) {
  if (!was) return { first: true };
  const studies = s => keyed(s.studies, x => x.id, x => str(x.label), studyText);
  const groups = s => new Map((s.studies || []).flatMap(x => (x.values || []).map(g => [`${x.id}\u0000${g.group}`, { name: `${x.label}: ${g.group}`, h: hash(groupText(g)) }])));
  const outputs = s => keyed(s.outputs, x => x.id, x => `${x.place?.label ? `${x.place.label}. ` : ''}${x.title}`, outputText);
  // a manuscript file is compared by its sections when it differs; a new version's file name (v8.16 to v8.17) is the same document
  const role = k => (/supplement/i.test(k) ? 'Supplement' : 'Manuscript');
  const before = new Map(docsOf(was).map(([k, v, same]) => [role(k), { v, same }])), sections = { added: [], removed: [], changed: [] };
  for (const [k, v, same] of docsOf(now)) {
    const r = role(k), old = before.get(r);
    if (old?.same === same) continue;
    if (!old) { sections.added.push(r); continue; }
    const [a, b] = await Promise.all([sectionsOf(old.v), sectionsOf(v)]);
    const d = diff(new Map([...a].map(([h, x]) => [h, { name: `${r}: ${h}`, h: x }])), new Map([...b].map(([h, x]) => [h, { name: `${r}: ${h}`, h: x }])));
    for (const part of ['added', 'removed', 'changed']) sections[part].push(...d[part]);
  }
  // a study no longer in the page is a record the review does not include now: counted, never named (the owner, 17 Nov 2026)
  const st = diff(studies(was), studies(now)), gone = new Set((was.studies || []).filter(x => !(now.studies || []).some(y => y.id === x.id)).map(x => `${x.label}: `));
  const gr = diff(groups(was), groups(now));
  gr.removed = gr.removed.filter(n => ![...gone].some(g => n.startsWith(g)));
  return { since: str(was.about?.generated), studies: { ...st, removed: st.removed.length }, groups: gr, outputs: diff(outputs(was), outputs(now)), sections };
}
