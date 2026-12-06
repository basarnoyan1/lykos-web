// Where a number of the app's manuscript comes from in the stored data (plan v1 step 6; the owner's rule, 4 Dec 2026: every table and
// figure is made from the database and refers back to it). Read-only, a first step: a number is paired with the cells of the project's
// saved tables that hold it and with the PRISMA flow count it states. Nothing in the text is rewritten or tied; a later step may keep a
// pairing on the number itself (a token, as an inserted result is).
//
// A number alone matches too much ("3" is in every table), so a cell counts only when its row also holds another number of the same
// sentence, or when the sentence names its row (the row's first cell, a patient or a study label, in the sentence's words). The flow
// count is read as the manuscript checks read it (lib/flow-numbers.mjs flowBoxAt: the words around the number name the box).
// Pure: the project, the sentence and a table renderer in; the sources out.
import { numsOf, LABEL } from './number-sources.mjs';
import { flowBoxAt, manuscriptFlowNumbers } from './flow-numbers.mjs';
import { textAnchor, locateAnchor } from './file-notes.mjs';

const NUM = /-?\d+(?:[.·]\d+)?/g;
// a number that is unlikely by chance: a decimal, or a whole number of 10 or more
const telling = n => /[.]/.test(n) || Math.abs(Number(n)) >= 10;
// rarer still: a decimal, or a whole number of 20 or more ("10 reports" and "1" fit a cell "for 10 y; 1" by chance)
const rare = n => /[.]/.test(n) || Math.abs(Number(n)) >= 20;
// the words that name a row, acronyms included ("GTR alone", "Incomplete + RT"), without the ones every sentence holds
const NAME_STOP = new Set(['and', 'the', 'of', 'in', 'or', 'with', 'for', 'to', 'by', 'at', 'on', 'vs', 'versus', 'median', 'range', 'mean', 'n', 'no', 'yes', 'iqr']);
const nameWords = t => new Set((plain(t).toLowerCase().match(/[a-z][a-z-]+/g) || []).flatMap(w => [w, ...w.split('-')]).filter(w => w.length > 1 && !NAME_STOP.has(w)));
const COMMON = new Set(['reported', 'stated', 'patients', 'patient', 'total', 'other', 'none', 'with', 'after', 'before', 'from', 'case', 'cases', 'study', 'studies']);
const plain = t => String(t ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const wordsOf = t => new Set((plain(t).toLowerCase().match(/[a-z][a-z-]{2,}/g) || []));

/**
 * The cells of every saved table, by row: [{ outputId, title, row, cells: [{ col, text, nums }], nums }]. `render(spec)` gives the
 * table as lib/output-render.mjs renderOutput does; a table that fails to render is left out.
 */
export function tableRows(outputs, render, specOf) {
  const out = [];
  for (const o of outputs || []) {
    const spec = specOf(o);
    if (!spec || spec.kind !== 'table' || spec.query?.from === 'figure-recipe') continue;
    let m;
    try { m = render(spec); } catch { continue; }
    for (const g of m.groups || []) for (const r of g.cells || g.rows || []) {
      const all = (m.columns || []).map((c, j) => { const text = plain(r[j]); return { col: c.label, text, nums: numsOf(text) }; });
      // the first cell names the row (a case, a study, a characteristic): its numbers ("Yao 2017, case 1") are a name, not values
      const cells = all.slice(1);
      out.push({ outputId: o.id, title: spec.title || 'Untitled table', group: m.grouped ? g.label : '', row: all[0]?.text || '', cells, nums: new Set(cells.flatMap(c => [...c.nums])) });
    }
  }
  return out;
}

/**
 * Analysis results as rows (lib/results.mjs results: the survival estimates, the pooled models, each with its formatted text), so a number
 * the text took from a result is paired with it: [{ resultKey, title, row, cells: [{ col, text, nums }], nums }].
 */
export function resultRows(results) {
  return (results || []).filter(r => r?.text != null && r.text !== '').map(r => {
    const text = plain(r.text), nums = numsOf(text);
    return { resultKey: r.key, title: r.group || 'Results', group: '', row: r.label || r.key, cells: [{ col: 'Result', text, nums }], nums };
  });
}

// What in a sentence is not a reported number: a citation's key ("[@doi-10.1111/…]", digits of a DOI), a token of the editor ("{{cite:…}}"),
// a label ("Table 2", "Figure 1A", "Supplementary Table S3", "eTable 4"), the 95 of "95% CI", and a software version ("Prism 11",
// "R 4.3.1"). Blanked at their length, so the places of
// the rest hold.
const NOT_VALUES = [/\[@[^\]]*\]/g, /\{\{[^}]*\}\}/g, LABEL, /\b(?:Supplementary\s+)?(?:Tables?|Fig(?:ure)?s?\.?)\s+S?\d+[A-Za-z]?(?:\s*(?:,|and|–|-)\s*S?\d+[A-Za-z]?)*/g, /\b95\s*%\s*(?=CI\b|confidence)/gi, /^\s*\d+(?:\.\d+)+\.?(?=\s+[A-Z])/g,
  /\b(?:version|v|Prism|Stata|SPSS|SAS|R)\s+\d+(?:\.\d+)*/g];
const blankOut = t => NOT_VALUES.reduce((x, re) => x.replace(re, m => ' '.repeat(m.length)), t);

// Where a sentence's clauses end: a comma or semicolon outside brackets ("…with SRS, 33% (19 of 58) after GTR alone, …"), not the comma
// of a list of numbers ("18, 20, 20 Gy").
function clauseCuts(t) {
  const cuts = []; let depth = 0;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === '(' || ch === '[') depth++;
    else if ((ch === ')' || ch === ']') && depth) depth--;
    else if (!depth && (ch === ';' || (ch === ',' && !(/\d/.test(t[i - 1] || '') && /^\s?\d/.test(t.slice(i + 1, i + 3)))))) cuts.push(i);
  }
  return cuts;
}

/** The numbers of a sentence that report something, each with where it stands in it (the flow reads the words around it). */
export function sentenceNumbers(sentence) {
  const t = blankOut(String(sentence || ''));
  return [...t.matchAll(NUM)].map(m => ({ number: numsOf(m[0]).values().next().value ?? m[0], at: m.index, end: m.index + m[0].length }))
    .filter(n => n.number != null && !(/^\d{4}$/.test(n.number) && Number(n.number) >= 1900 && Number(n.number) <= 2100));   // a year is no count
}

// how many rows hold each number, once a list of rows: a decimal only one row of the whole record holds is that row's
const holders = new WeakMap();
function holdersOf(rows) {
  let m = holders.get(rows);
  if (!m) { m = new Map(); for (const r of rows) for (const n of r.nums) m.set(n, (m.get(n) || 0) + 1); holders.set(rows, m); }
  return m;
}

/**
 * The sources of each number of `sentence`: [{ number, sources: [{ kind: 'cell', outputId, title, row, col, text, also } |
 * { kind: 'flow', label, value, review }] }], most likely first, at most `max` cells a number. `also` counts the other numbers of the
 * sentence the cell's row holds.
 */
export function numberLinks(s, sentence, rows, { max = 3 } = {}) {
  const nums = sentenceNumbers(sentence), cuts = clauseCuts(sentence);
  const clauseOf = at => cuts.filter(c => c <= at).length;
  const flow = (() => { try { return manuscriptFlowNumbers(s); } catch { return []; } })();
  const held = holdersOf(rows);
  return nums.map(n => {
    const sources = [];
    const box = flowBoxAt(sentence.slice(0, n.at), sentence.slice(n.end));
    for (const f of flow) {
      const v = f.figure || f.project;
      if (!v || !box || f.id !== box) continue;   // only the box the words around the number name
      if (String(v.total) === n.number || (v.parts || []).some(p => String(p) === n.number)) sources.push({ kind: 'flow', label: f.label, value: n.number, review: f.reviewName || '' });
    }
    // the other numbers of the same clause ("33% (19 of 58) after GTR alone"): a number far off in a long sentence pairs by chance
    const k = clauseOf(n.at), clause = new Set(nums.filter(x => clauseOf(x.at) === k).map(x => x.number));
    const near = [...clause].filter(x => x !== n.number && telling(x));
    const words = nameWords(sentence.slice(k ? cuts[k - 1] : 0, cuts[k] ?? sentence.length));
    const cells = [];
    // a decimal the sentence states that one row of the record alone holds ("11.8 Gy", "76.9%"): that row, whatever else the sentence says
    const unique = /[.]/.test(n.number) && held.get(n.number) === 1;
    // ... in a busy cell too when it has two figures or more ("0.61", "7.5"; not "0.9")
    const uniqueAnywhere = unique && n.number.replace(/^-?0*\.?0*/, '').replace('.', '').length >= 2;
    for (const r of rows) {
      if (!r.nums.has(n.number)) continue;
      // another telling number of the clause in the same row (not a small whole number, which any row may hold); the row is named when
      // the sentence holds every longer word of its label ("radiological progression", "marginal dose")
      const busyRow = r.nums.size > 8;
      const also = busyRow ? 0 : near.filter(x => r.nums.has(x)).length;
      // the row is named when the clause holds every word of its label; a small whole number it holds still needs the cell to fit
      const label = [...nameWords(r.row)].filter(w => !COMMON.has(w) && !/^\d/.test(w));
      const named = label.length > 0 && label.every(w => words.has(w));
      for (const c of r.cells) {
        if (!c.nums.has(n.number)) continue;
        // the strongest: another telling number of the clause in the same cell, and nothing in the cell the clause does not say
        // ("24 [9–90]" for "24 months (range, 9–90 months)"; not "5/13 (38.5)" for "38% (5 of 13)")
        const beside = near.filter(x => c.nums.has(x)).length;
        const fits = [...c.nums].every(x => clause.has(x));
        // a cell full of numbers (a GRADE summary, a list of doses) holds many by chance: it counts by its name, or with two beside
        const busyCell = c.nums.size > 4;
        const strong = beside > 1 || near.some(x => rare(x) && c.nums.has(x));
        const besideRare = near.filter(x => rare(x) && c.nums.has(x)).length;
        if (!(beside && fits && strong) && !(beside > 1 && (!busyCell || besideRare > 1)) && !(also >= 2) && !(named && fits && !busyCell && (telling(n.number) || also > 0 || c.nums.size > 1)) && !(unique && (!busyCell || uniqueAnywhere))) continue;
        cells.push({ kind: r.resultKey ? 'result' : 'cell', ...(r.resultKey ? { resultKey: r.resultKey } : { outputId: r.outputId }), title: r.title, group: r.group, row: r.row, col: c.col, text: c.text, also: also + beside, named, unique });
      }
    }
    cells.sort((a, b) => b.also - a.also || b.named - a.named || (a.kind === 'result') - (b.kind === 'result'));
    return { number: n.number, sources: [...sources, ...cells.slice(0, max)] };
  });
}

// ---- a link kept on a number of the text (plan v1 step 6, second part) -------------------------------------------------------------
// The text is not changed: the manuscript keeps `numberLinks` { id: { block, anchor, number, source } }, the anchor a quote of the number
// with the words around it in the paragraph's text without its tokens (lib/file-notes.mjs textAnchor), so an edit elsewhere in the
// paragraph keeps it. The source is the cell, result or flow count the number was paired with; it is looked up again on each draw, and a
// link whose source no longer holds the number is shown as changed.

/** A paragraph's text as the page shows it without its tokens (citations, results, notes, comments): what an anchor is made in. */
export const plainText = t => String(t || '').replace(/\[@[^\]]*\]|\{\{[^}]*\}\}/g, '');

/** The anchor of the `k`-th number of `sentence` (as sentenceNumbers lists them) in a paragraph's text, or null. */
export function numberAnchor(blockText, sentence, k) {
  const plain = plainText(blockText), sent = plainText(sentence), n = sentenceNumbers(sentence)[k];
  if (!n) return null;
  // the number's place in the sentence without tokens: count the token characters before it
  const before = sentence.slice(0, n.at), at = plainText(before).length;
  const from = plain.indexOf(sent.trim());
  if (from < 0) return null;
  const lead = sent.length - sent.trimStart().length;
  const start = from + at - lead, end = start + (n.end - n.at);
  return textAnchor(plain, start, end);
}

/** The keyed source of a pairing, kept on the link (what is needed to find it again, and the value it held). */
export const linkSource = (x, number) => x.kind === 'flow' ? { kind: 'flow', label: x.label, review: x.review || '', value: number }
  : { kind: x.kind, ...(x.kind === 'result' ? { resultKey: x.resultKey } : { outputId: x.outputId }), title: x.title, group: x.group || '', row: x.row, col: x.col, value: number, text: x.text };

/**
 * What a link's source holds now: { state: 'held' | 'changed' | 'gone', text }. `rows` as tableRows and resultRows give them, `flow` as
 * lib/flow-numbers.mjs manuscriptFlowNumbers does.
 */
export function linkState(link, rows, flow = []) {
  const src = link?.source || {};
  if (src.kind === 'flow') {
    const f = flow.find(x => x.label === src.label && (x.reviewName || '') === (src.review || '')), v = f && (f.figure || f.project);
    if (!v) return { state: 'gone', text: '' };
    const held = String(v.total) === src.value || (v.parts || []).some(p => String(p) === src.value);
    return { state: held ? 'held' : 'changed', text: String(v.total) };
  }
  const r = rows.find(x => (src.kind === 'result' ? x.resultKey === src.resultKey : x.outputId === src.outputId && x.row === src.row && (x.group || '') === (src.group || '')));
  const c = r?.cells.find(x => x.col === src.col) || (src.kind === 'result' ? r?.cells[0] : null);
  if (!c) return { state: 'gone', text: '' };
  return { state: c.nums.has(src.value) ? 'held' : 'changed', text: c.text };
}

/** Where a link stands in a paragraph's plain text now, or null when its number is no longer there. */
export const linkPlace = (blockText, link) => locateAnchor(plainText(blockText), link?.anchor);
