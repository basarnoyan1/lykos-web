// A table's footnote marks (5 Dec 2026, Başar on the RT table: "when clicked to a cell with a superscript letter explanation make it
// easier to see it"). A cell such as "NRᵇ (10 from surgery)" carries a mark whose words are in the table's own notes ("ᵇ The RT start
// date is not reported; …"). The words are the notes' own, cut at the next mark or the end of the mark's first sentence; never rewritten.

/** The marks a cell may carry: superscript letters, then the usual symbols. */
export const MARKS = 'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ†‡§¶';
const MARK = new RegExp(`[${MARKS}]`, 'gu'), HAS = new RegExp(`[${MARKS}]`, 'u');

/** The notes' words for each mark they define: Map(mark → words). A mark defines words where it begins the notes or follows a space. */
export function footnoteMap(notes) {
  const text = String(notes ?? ''), out = new Map(), at = [];
  for (const m of text.matchAll(MARK)) if ((m.index === 0 || /\s/.test(text[m.index - 1])) && /\s/.test(text[m.index + 1] || '')) at.push(m);
  at.forEach((m, i) => {
    const end = i + 1 < at.length ? at[i + 1].index : text.length;
    let words = text.slice(m.index + 1, end).trim();
    const stop = words.search(/\.(?=\s+[A-Z(])/);
    if (stop >= 0) words = words.slice(0, stop + 1);
    if (words && !out.has(m[0])) out.set(m[0], words);
  });
  return out;
}

/** The marks a text carries that the notes define, in their order there: [{ mark, text }]. */
export function footnotesOf(notes, text) {
  const map = footnoteMap(notes), used = new Set(String(text ?? '').match(MARK) || []);
  return [...map].filter(([m]) => used.has(m)).map(([mark, words]) => ({ mark, text: words }));
}

/** Markup with each defined mark in its text (outside tags) wrapped to show its words on hover. `esc` escapes an attribute's value. */
export function markFootnotes(html, map, esc) {
  if (!map?.size) return html;
  return String(html).replace(/>([^<]*)</g, (all, t) => (HAS.test(t) ? `>${t.replace(MARK, m => (map.has(m) ? `<span class="out-fn" title="${esc(`${m} ${map.get(m)}`)}">${m}</span>` : m))}<` : all));
}
