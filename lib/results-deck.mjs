// The meeting decks for the Summary page (plan §4.15j, "Slides"), apart from lib/results-page.mjs so the app's start-up graph does not carry
// them: resultsSnapshot imports this when it exports. A deck's slides that the page can draw from what it already holds are kept: a text
// slide, a slide of one of the page's outputs (`output:`) and a slide that asks Explore (`explore:`, answered on the page's rows). A pasted
// picture or a typed table, and a slide of a source the page does not hold, are counted and left out; so are the deck's meeting notes,
// dates and tasks, as the page leaves notes and tasks out. The post hoc gap questions (lib/change-gaps.mjs: the moderators' permutation
// tests take seconds) are answered here, so the page runs none of them on its one thread.
import { exploreQuestion, EXPLORE_SHOWS, gapQuestion } from './slide-explore.mjs';
import { GAP_SHOWS, gapAnswer } from './change-gaps.mjs';
import { rowSetOf } from './change-explore.mjs';
import { changeRowsConfig } from './change-rows.mjs';
import { lib_cells$valueOf as valueOf } from "../boot.mjs";

const KINDS = new Set(['text', 'table', 'figure']);
const kept = new Map();
const keep = (k, v) => { kept.set(k, v); while (kept.size > 16) kept.delete(kept.keys().next().value); return v; };
const digest = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
// a path in this Mac's home folder, in a slide's own words, says ~ (lib/personal-data.mjs keeps the same rule for the shared copy)
const homeless = t => (typeof t === 'string' ? t.replace(/\/Users\/[^/\s"'`]+/g, '~') : '');

/** The decks of `s.presentation` with a block, the first the one without an id (the project's own), as { id, title, blocks }. */
export function decksOf(s) {
  const p = s.presentation;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return [];
  return [{ id: 'presentation', title: p.title, blocks: p.blocks }, ...(Array.isArray(p.decks) ? p.decks : [])]
    .filter(d => Array.isArray(d?.blocks) && d.blocks.length).map((d, i) => ({ id: String(d.id || `deck-${i}`), title: String(d.title || 'Presentation'), blocks: d.blocks }));
}

/** Which of a deck's blocks the page draws: 'text', 'output' (its id among `outputIds`), 'explore', or null (left out). */
export function slideKind(b, outputIds) {
  if (!b || !KINDS.has(b.kind)) return null;
  const key = String(b.sourceKey || '');
  if (key.startsWith('output:')) return outputIds.has(key.slice(7)) ? 'output' : null;
  if (key.startsWith('explore:')) { const q = exploreQuestion(key); return q && (q.show == null || EXPLORE_SHOWS.includes(q.show)) ? 'explore' : null; }
  // a block with a source of another kind (a package item, an app view, a dataset) or with pasted content (an image, typed rows) is not drawn
  if (key || b.image || b.rows || b.columns) return null;
  return b.kind === 'text' ? 'text' : null;
}

/**
 * The page's decks: { decks: [{ id, title, slides: [{ id, kind, title, text?, source?, caption?, notes? }], left }], active, answers } or null when no
 * deck has a slide the page draws. `outputIds` are the page's outputs; `inputs` the change inputs (lib/change-records.mjs changeInputs), for
 * the gap questions' answers, keyed by their source key.
 */
export function deckPart(s, outputIds, inputs = null) {
  const decks = [], answers = {};
  const valueOf = inputs ? valueReader(s, rowSetOf(inputs, 'primary')?.plan) : null;
  for (const d of decksOf(s)) {
    const slides = [];
    let left = 0;
    for (const b of d.blocks) {
      const kind = slideKind(b, outputIds);
      // an Explore slide needs the change synthesis' rows the page holds (lib/results-explore.mjs)
      if (!kind || (kind === 'explore' && !inputs)) { left++; continue; }
      const slide = { id: String(b.id || `slide-${slides.length + 1}`), kind, title: homeless(b.title) };
      if (kind === 'text') slide.text = homeless(b.text);
      else slide.source = String(b.sourceKey);
      if (b.caption) slide.caption = homeless(b.caption);
      if (b.speakerNotes) slide.notes = homeless(b.speakerNotes);
      if (kind === 'explore') {
        const q = exploreQuestion(b.sourceKey);
        if (GAP_SHOWS.includes(q.show) && !(slide.source in answers)) {
          // a gap question the page cannot answer (no rows) is left out rather than drawn as an error
          try {
            const { prim, other, opts } = gapQuestion(inputs, q, q.show, valueOf);
            // kept for the rows it was made from (with the moderators' term columns), so a process that exports again (the app's Keep
            // summary page updated) does not refit: the permutation tests took 27 s on Sham in Node at load 24 (30 Nov 2026)
            const k = `${inputs.key}|${slide.source}|${q.show === 'moderators' ? digest(JSON.stringify(prim.map(r => (q.terms || []).map(t => r[t.code] ?? null)))) : ''}`;
            answers[slide.source] = kept.get(k) || keep(k, gapAnswer(q.show, prim, other, { ...opts, perm: q.show === 'moderators' && !!q.perm }));
          } catch { left++; continue; }
        }
      }
      slides.push(slide);
    }
    if (slides.length) decks.push({ id: d.id, title: homeless(d.title), slides, left });
  }
  // the deck the app last showed opens first
  const active = decks.find(d => d.id === String(s.presentation?.activeId || ''))?.id || decks[0]?.id;
  return decks.length ? { decks, active, answers } : null;
}

/** One extraction value of a trial's paper, as the app's slides read it (lib/slide-explore.mjs valueReader). */
function valueReader(s, plan) {
  const table = changeRowsConfig(plan?.rows || {}).table || (s.templates || [])[0]?.id;
  return (paper, col) => valueOf(s, { study: paper, column: `${table}.${col}` })?.reported ?? null;
}
