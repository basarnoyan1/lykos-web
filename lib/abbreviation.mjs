// A table cell named by its abbreviation (slides and the Tables view, 30 Nov 2026); kept apart from lib/text.mjs, which the first view loads.
// "UPDRS-III: Unified Parkinson's …" → "UPDRS-III" (≤16 chars, ≤2 words, 2 capitals), or ''; tables show it, the whole on hover
export function abbreviationOf(text) {
  const short = /^([^:\s][^:]{1,15}):\s+\S.{6,}$/s.exec(String(text ?? ''))?.[1];
  return short && short.split(' ').length <= 2 && (short.match(/[A-Z]/g) || []).length >= 2 ? short : '';
}
// "2.5 points (Shulman 2010; motor score, minimal, anchor and distribution)" → "2.5 points (Shulman 2010)": a value with its source's
// author and year, the note after them on hover; '' when the cell is not of that shape
export function citedShortOf(text) {
  const m = /^([^()]{1,30}?)\s*\(([\p{Lu}][\p{L}'’\- ]{1,40}?(?: et al\.?)? \d{4}[a-z]?)\s*[;,]\s*[^()]+\)$/u.exec(String(text ?? '').trim());
  return m ? `${m[1]} (${m[2]})` : '';
}
/** The short form a table cell shows, the whole on hover: its abbreviation or its value with the source's author and year; '' for none. */
export const shortFormOf = text => abbreviationOf(text) || citedShortOf(text);
