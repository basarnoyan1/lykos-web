// Pure text helpers with no imports, so any module can use them without joining an import cycle (docs/Structure_Audit_2026-11.md,
// step 4a). html.mjs re-exports `esc` and `plainText` for the files that import them there (a shim counted in lint-layers.baseline.txt).

/** For text and quoted-attribute contexts: all five characters, `'` included, so a single-quoted attribute is safe too. */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The words of an HTML fragment, as a title holds them: tags dropped, the five escapes read back, spaces collapsed. */
export const plainText = s => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** For XML, SVG and markup whose attributes are double-quoted: `&<>"`, not `'`, so a Word, Excel or SVG file's bytes stay as they were. In a
 *  single-quoted attribute use `esc`. */
export const escXml = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The last part of a slash path, `p.split('/').pop()` without the array: 'a/b/c.pdf' → 'c.pdf', 'c.pdf' → 'c.pdf', 'a/b/' → ''. */
export const baseName = p => p.slice(p.lastIndexOf('/') + 1);
/** A file name as a person reads it: a name saved from a web address keeps its escapes on disk ("jnen%2Fnlaa107.pdf"); shown, they are decoded
 * ("jnen/nlaa107.pdf"). Only for display: the path that reads the file is never changed. */
export const readableName = n => { const s = String(n ?? ''); if (!/%[0-9a-f]{2}/i.test(s)) return s; try { return decodeURIComponent(s); } catch { return s; } };

/** The UTC day of a date as YYYY-MM-DD, `d.toISOString().slice(0, 10)`: the day of a stored stamp. It is not the local day near midnight;
 *  for what a person here calls today use localDay. */
export const isoDay = (d = new Date()) => d.toISOString().slice(0, 10);

/** The local calendar day of a date as YYYY-MM-DD: what a person in this time zone calls that day. */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** One CSV cell (RFC 4180): quoted when it holds a quote, a comma or a line break (CR or LF), its quotes doubled; null and undefined are ''. */
export const csvCell = v => { const x = String(v ?? ''); return /[",\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
/** A patient's label as the app shows it: a stored " · " between the study and the case reads " - " (Başar, 5 Dec 2026: "dont use those dots
 * please use '-' instead"). Display only: the stored label, ids and anything that reads the label back are unchanged. */
export const shownLabel = t => String(t ?? '').replace(/ · /g, ' - ');   // lint-allow-dot: reads the stored separator
