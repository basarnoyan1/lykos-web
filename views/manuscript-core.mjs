// Manuscript: what the view's parts share (views/manuscript.mjs is the entry). The document and its citation style, the shared state
// of the page and the inspector (MS: one object, because a module cannot reassign another's let), the hooks the entry hands its parts
// (H: they sit above the parts, which cannot import the entry back), and the helpers more than one part reads.
import { store$get as get, store$getVersion as getVersion } from "../boot.mjs";
import { lib_manuscript$numbering as numbering, lib_manuscript$compactNumbers as compactNumbers } from "../boot.mjs";
import { withPackage } from '../lib/package-cites.mjs';
import { classifyStructure, structureCounts, keptWords } from '../lib/manuscript-structure.mjs';
import { formatReference, inText } from '../lib/cite.mjs';
import { lib_screen$isIncluded as isIncluded } from "../boot.mjs";
import { lib_workflow$projectMode as projectMode } from "../boot.mjs";
import { journalContext } from '../lib/journal-context.mjs';
import { headerFooterParts } from '../lib/docx-write-doc.mjs';
import { citeIndex } from '../lib/cite-index.mjs';

export const MS = {
  chosen: new Set(),   // references picked for the next citation
  pick: '',            // the search over references and results (Cite, Insert a result)
  sectionPick: null,   // the outline section the Outline tool shows
  revealKey: null,     // a reference to show in the Cite list (a citation's Go to reference in list)
  findState: { open: false, query: '', replace: '', caseSensitive: false, wholeWord: false, at: -1 },
  mounted: null,       // the view's root while it is on screen, for the menu bar's menus
  citeOpen: false,     // arrived from Needs attention: the reference list's findings open
};

/** Functions of the entry that its parts call; the entry sets them once when it loads. */
export const H = {};

/** The manuscript's parts as a journal counts them (lib/manuscript-structure.mjs). */
export function structure(blocks = blocksOf()) {
  const roles = classifyStructure(blocks);
  return { roles, counts: structureCounts(blocks, { roles, citedCount: numbering(blocks, withPackage(get(), blocks, doc())).size }) };
}

export const doc = () => get().manuscript || { blocks: [], snapshot: {} };
// One answer for the whole manuscript, its checks and its exports (lib/journal-context.mjs).
export const citationStyle = () => journalContext(get()).citationStyle;
export const refStyle = () => journalContext(get()).referenceStyle;

/**
 * A group of adjacent citations as the reader will see it. Numbered: "[1,2]"
 * with runs collapsed, numbers by first appearance. Author–year: "(Brat, 1998;
 * Louis, 2021)". Unresolved keys stay visible in either style.
 */
export function formatGroup(group, byKey, numbers, { locator = true, style = citationStyle() } = {}) {
  if (style === 'numbered') {
    const nums = group.map(c => numbers.get(c.key)).filter(Boolean);
    const missing = group.filter(c => !byKey.has(c.key)).map(c => `@${c.key}`);
    const parts = [nums.length ? compactNumbers(nums) : '', ...missing].filter(Boolean);
    const loc = locator ? group.map(c => c.locator).filter(Boolean).join('; ') : '';
    return `[${parts.join(',')}${loc ? `, ${loc}` : ''}]`;
  }
  return `(${group.map(c => {
    const p = byKey.get(c.key);
    if (!p) return `@${c.key}`;
    return `${inText(p)}${locator && c.locator ? `, ${c.locator}` : ''}`;
  }).join('; ')})`;
}
export const blocksOf = () => doc().blocks || [];
// Words the text keeps capitalised (lib/manuscript-structure.mjs), worked out once per change of the document.
let keptAt = null;
export const keptNow = () => { const v = getVersion(); if (keptAt?.v !== v) keptAt = { v, words: keptWords(blocksOf()) }; return keptAt.words; };

/**
 * The works the manuscript cites, in citation order for a numbered style and
 * A–Z for author–year, each formatted in the reference style: what the
 * document's reference list and the Word export show.
 */
export function referenceList(library, numbers, { numbered = citationStyle() === 'numbered', referenceStyle = refStyle() } = {}) {
  const byKey = library instanceof Map ? library : citeIndex(library);
  const keys = [...numbers.keys()].filter(key => byKey.has(key)).sort(numbered ? (a, b) => numbers.get(a) - numbers.get(b)
    : (a, b) => String(byKey.get(a).label).localeCompare(String(byKey.get(b).label)));
  return { keys, lines: keys.map((k, i) => `${numbered ? numbers.get(k) : i + 1}. ${formatReference(byKey.get(k), referenceStyle)}`) };
}

export const manuscriptFigures = (d, blocks = d.blocks || []) => [...blocks, ...headerFooterParts([...blocks.filter(b => b.props?.section).map(b => b.props.section), d.section || {}]).flatMap(p => p.blocks || [])].filter(b => b.type === 'figure');

/** A heading as a reader names it: citation and result tokens left out. */
export const headingText = t => String(t || '').replace(/\[@[^\]]*\]|\{\{[^}]*\}\}/g, '').replace(/\s+/g, ' ').trim();

export function libraryRecords(s) {
  // the manuscript's own references (records its citations brought in that are not candidate studies, kept by importManuscript)
  // count as library records for its citations, without entering the screening
  // the same records as lib/reference-list.mjs citableRecords, written out here because the view is also loaded without that module
  const own = new Set((s.papers || []).map(p => p.key));
  return [...(s.papers || []).map(p => ({ ...p, included: projectMode(s) === 'workspace' || isIncluded(s, p.id) })),
    ...(s.manuscript?.references || []).filter(r => r?.key && !own.has(r.key)).map(r => ({ ...r, included: false }))];
}

/**
 * Supplementary tables and figures. Each is a file kept with the project and a
 * caption; its number follows its order. A token in the text, {{fig:id}} or
 * {{tab:id}}, renders as "Figure 2" / "Table S1" and renumbers as the list
 * changes, so a caption and its mention cannot drift apart.
 */
export const ASSET_KINDS = [['figure', 'Figure'], ['table', 'Table'], ['supp-figure', 'Figure S'], ['supp-table', 'Table S']];
export function assetLabel(a, assets) {
  const same = assets.filter(x => x.kind === a.kind);
  const n = same.findIndex(x => x.id === a.id) + 1;
  return `${ASSET_KINDS.find(k => k[0] === a.kind)?.[1] || 'Item'}${a.kind.startsWith('supp') ? '' : ' '}${n}`;
}
// The tables and figures the app draws that the text holds (views/paper-place.mjs inserts them): each by its place and what draws it, a link to it

/** A small CSV reader: quotes, escaped quotes, CRLF; rows padded to one width. */
export function parseCsv(text) {
  const rows = [[]]; let field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ',') { rows[rows.length - 1].push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      rows[rows.length - 1].push(field); field = ''; rows.push([]);
    } else field += ch;
  }
  rows[rows.length - 1].push(field);
  if (rows[rows.length - 1].every(c => c === '')) rows.pop();
  const w = Math.max(1, ...rows.map(r => r.length));
  return rows.map(r => [...r, ...Array(w - r.length).fill('')]);
}
