// The record a citation names. A citation is written with the record's key (lib/study-references.mjs studyCiteRun), and a record's key can
// change after it was cited while its id stays (4 Dec 2026: a pooled case review cites a Korean case report by its id, which was its key before a
// lookup re-keyed it to its OpenAlex work, and the manuscript checks said "No record for" a record the library holds). A key is looked up
// first, then an id no record holds as its key. Pure, no imports.
/** A Map from each citable name (key, then id) to its record. */
export function citeIndex(library = []) {
  const out = new Map();
  for (const p of library) if (p?.key != null && !out.has(p.key)) out.set(p.key, p);
  for (const p of library) if (p?.id != null && !out.has(p.id)) out.set(p.id, p);
  return out;
}
