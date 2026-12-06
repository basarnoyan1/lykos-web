// Ordinal recommendations express the direction and strength of an AI assessment.
export const SCREEN_CONFIDENCE = Object.freeze({
  'definitely-include': 'Definitely include',
  'maybe-include': 'Maybe include',
  unclear: 'Unclear',
  'maybe-exclude': 'Maybe exclude',
  'definitely-exclude': 'Definitely exclude',
});

export function recommendationFor(level, reasons = []) {
  if (!Object.hasOwn(SCREEN_CONFIDENCE, level)) level = 'unclear';
  return { level, label: SCREEN_CONFIDENCE[level], needsReview: !level.startsWith('definitely-'), reasons: [...new Set(reasons)] };
}

// A clipped quote must retain an immediately preceding negation, including an intervening article.
const omittedNegation = /(?:\b(?:no|not|never|neither|nor|without)|\b\p{L}+n['’]t)\s+(?:(?:a|an|any|the)\s+)?[“"'(\[]*$/iu;

// Inputs are normalized by the reader for its source format. Check each occurrence in context.
export function containsScreeningQuote(text, quote) {
  if (!quote) return false;
  const word = c => !!c && /[\p{L}\p{N}]/u.test(c);
  const compound = c => /[-‐‑]/.test(c || '');
  for (let at = text.indexOf(quote); at >= 0; at = text.indexOf(quote, at + 1)) {
    const end = at + quote.length;
    const partialStart = word(quote[0]) && (word(text[at - 1]) || compound(text[at - 1]) && word(text[at - 2]));
    const partialEnd = word(quote.at(-1)) && (word(text[end]) || compound(text[end]) && word(text[end + 1]));
    if (partialStart || partialEnd) continue;
    if (!omittedNegation.test(text.slice(Math.max(0, at - 48), at))) return true;
  }
  return false;
}
