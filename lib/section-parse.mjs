// A section's value from its files' bytes, off the page's thread (lib/section-parse-worker.mjs; docs/footprint-2026-11.md, "The open's
// sections parsed in a worker", 29 Nov 2026). Parsed on the page, the Sham review's sections made their texts (two bytes a character, as
// one character past Latin-1 makes a whole text) and a new string for every occurrence of a repeated one (1,123,483 strings, 49,676
// different, in the values alone) on the page's heap, which WebKit then kept: in a headless WebKit the five largest sections left the web
// content process at 438 MB read on the page and 214 MB read in a worker. The worker's heap goes with the worker, and WebKit's structured
// clone sends a repeated string once, so the page receives each section with its repeated strings already held once.
// It imports nothing: the desktop build puts project-format.mjs in first-view.mjs, which a worker cannot load (app/build.mjs), so the two
// joins are this module's own copies of project-format.mjs addMapChunk and joinNest (app/test/project-sections-app.test.mjs holds them
// to the same values).

const decoder = new TextDecoder();
const HEX = '0123456789abcdef';
/**
 * The text of a file's UTF-8 bytes with every character past Latin-1 written as its JSON escape (\uXXXX, a pair for one past U+FFFF):
 * JavaScriptCore keeps a text in one byte a character only when every character fits, and the strings JSON.parse makes of a text are as
 * wide as the text, so one "ş" or "±" in a section made all of its strings two bytes a character (a test in jsc: 400,000 strings of 70
 * characters, 133 MB with none and 191 MB with one). Outside a string JSON is ASCII, and a raw character inside one can never follow a
 * backslash, so the escape parses to the same character; only the strings that hold one are wide. A malformed sequence is left as it is
 * (the decoder makes it U+FFFD, as before).
 */
export function narrowText(bytes) {
  const n = bytes.length;
  // the scan skips four ASCII bytes at a time (no high bit in the word): the open's texts are mostly ASCII
  const aligned = (4 - (bytes.byteOffset & 3)) & 3, words = n - aligned >= 4 ? new Uint32Array(bytes.buffer, bytes.byteOffset + aligned, (n - aligned) >> 2) : null;
  const wordEnd = words ? aligned + words.length * 4 : 0;
  const next = from => {   // the index of the next byte 0xC4 or more (the lead of a character past U+00FF) from `from`, or n
    let i = from;
    while (i < n) {
      if (words && i >= aligned && i < wordEnd && !((i - aligned) & 3)) {
        let w = (i - aligned) >> 2;
        while (w < words.length && !(words[w] & 0x80808080)) w++;
        i = aligned + w * 4;
        if (i >= n) return n;
      }
      if (bytes[i] >= 0xc4) return i;
      i++;
    }
    return n;
  };
  let i = next(0);
  if (i === n) return decoder.decode(bytes);
  // one pass: where each well-formed character past U+00FF starts, its code point and length
  const at = [], cps = [], lens = [];
  let size = n;
  for (; i < n; i = next(i)) {
    const [cp, len] = charAt(bytes, i, n);
    if (cp < 0) { i++; continue; }
    at.push(i); cps.push(cp); lens.push(len);
    size += (cp > 0xffff ? 12 : 6) - len;
    i += len;
  }
  if (!at.length) return decoder.decode(bytes);   // only malformed sequences: as before
  // the bytes between them copied as they are, each one written as its escape
  const out = new Uint8Array(size);
  const put = (o, u) => { out[o] = 0x5c; out[o + 1] = 0x75; for (let k = 0, s = 12; k < 4; k++, s -= 4) out[o + 2 + k] = HEX.charCodeAt((u >> s) & 15); return o + 6; };
  let o = 0, from = 0;
  for (let k = 0; k < at.length; k++) {
    out.set(bytes.subarray(from, at[k]), o);
    o += at[k] - from;
    const cp = cps[k];
    if (cp > 0xffff) { const c = cp - 0x10000; o = put(put(o, 0xd800 + (c >> 10)), 0xdc00 + (c & 0x3ff)); } else o = put(o, cp);
    from = at[k] + lens[k];
  }
  out.set(bytes.subarray(from), o);
  return decoder.decode(out);
}
/** The code point of the well-formed UTF-8 sequence at i whose lead byte is 0xC4 or more, and its length; [-1, 0] when malformed. */
function charAt(bytes, i, n) {
  const b = bytes[i], c1 = bytes[i + 1], c2 = bytes[i + 2], c3 = bytes[i + 3];
  const cont = c => (c & 0xc0) === 0x80;
  if (b < 0xe0) return i + 1 < n && cont(c1) ? [((b & 0x1f) << 6) | (c1 & 0x3f), 2] : [-1, 0];
  if (b < 0xf0) {
    if (!(i + 2 < n && cont(c1) && cont(c2))) return [-1, 0];
    const cp = ((b & 0x0f) << 12) | ((c1 & 0x3f) << 6) | (c2 & 0x3f);
    return cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff) ? [-1, 0] : [cp, 3];   // overlong or a lone surrogate: left to the decoder
  }
  if (b < 0xf5 && i + 3 < n && cont(c1) && cont(c2) && cont(c3)) {
    const cp = ((b & 0x07) << 18) | ((c1 & 0x3f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f);
    return cp < 0x10000 || cp > 0x10ffff ? [-1, 0] : [cp, 4];
  }
  return [-1, 0];
}
const textOf = part => (typeof part === 'string' ? part : narrowText(part));

/**
 * The value of one section from its parts in order (each an Uint8Array of a file's text, or the text itself), as joinHead builds it on
 * the page: a plain section's one part parsed; a chunked list's items in order, a map built from its chunks' entries, a nest joined.
 * Throws as the page's parse does (a SyntaxError for a part that is not JSON).
 */
export function parseSection({ chunked, kind, key, parts }) {
  if (!chunked) return JSON.parse(textOf(parts[0]));
  const items = [], map = {}, nests = [];
  for (let k = 0; k < parts.length; k++) {
    const v = JSON.parse(textOf(parts[k]));
    parts[k] = null;
    if (kind === 'list') { if (Array.isArray(v)) for (const x of v) items.push(x); else items.push(v); }
    else if (kind === 'map') addMapChunk(map, v);
    else if (kind === 'nest') nests.push(v);
    else throw new Error(`A chunked section of an unknown kind: ${kind}`);
  }
  return kind === 'list' ? items : kind === 'nest' ? joinNest(nests, key) : map;
}

const plainMap = v => !!v && typeof v === 'object' && !Array.isArray(v) && typeof v.toJSON !== 'function';
/** project-format.mjs addMapChunk: a parsed map chunk's entries as own data properties (a JSON key may be "__proto__"). */
function addMapChunk(map, chunk) {
  for (const key of Object.keys(chunk)) {
    if (key in Object.prototype) Object.defineProperty(map, key, { value: chunk[key], enumerable: true, writable: true, configurable: true });
    else map[key] = chunk[key];
  }
}
/** project-format.mjs joinNest: chunk 0 the section, each later chunk { K: bucket } joined into K's members. */
function joinNest(chunks, key = undefined) {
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
