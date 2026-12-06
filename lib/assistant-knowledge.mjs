// The assistant's knowledge base (the owner, 28 Nov 2026: "teach everything that you know about lykos and the papers to the inapp
// assistant"), looked up on demand with the `knowledge` tool instead of riding in every prompt: the prompt carries one line naming it.
// Four kinds, each from where it is kept:
// - lykos: how the app works and where things are (lib/assistant-knowledge-entries.mjs, written from the plan and the docs, and the
//   help topics of lib/help-topics.mjs);
// - method: the methods Lykos runs and how it runs them (the same entries file);
// - project: this project's own rules and decisions, read live from its guide files (AGENTS.md, PLAN.md, NOTES.md, the registration's
//   departures file) and its registration, split at their headings; nothing about a project is written into the app;
// - study: one included study's facts as extracted, each value with its proof (page and quote), from the record.
// A lookup returns a few short passages with their source, so an answer can cite where a fact is kept.
import { HELP_TOPICS } from './help-topics.mjs';
import { lib_text$baseName as baseName } from "../boot.mjs";
import { lib_cells$cellsOf as cellsOf, lib_cells$valueOf as valueOf, lib_cells$proofOf as proofOf, lib_cells$loadProofs as loadProofs } from "../boot.mjs";
import { KNOWLEDGE } from './assistant-knowledge-entries.mjs';
import { readProjectSection, searchEntries } from './project-memory.mjs';

export const KINDS = ['lykos', 'method', 'project', 'study'];
// the guide files a project folder keeps at its top (docs/Research_Project_Standard.md); a project without them has no project passages
export const GUIDE_FILES = ['AGENTS.md', 'PLAN.md', 'NOTES.md', 'AGENTS details.md'];
const PASSAGE = 1400, RETURNED = 900;

const clip = (s, n) => { s = String(s ?? '').replace(/\s+\n/g, '\n').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/** The app's own entries: the written ones and the help topics, as search entries ({ kind, id, text }, title and source kept). */
export const appEntries = () => [
  ...KNOWLEDGE.map(e => ({ kind: e.kind, id: e.id, title: e.title, source: e.source, text: `${e.title} ${e.words || ''}\n${e.text}` })),
  ...HELP_TOPICS.map(t => ({ kind: 'lykos', id: `help:${t.id}`, title: t.question, source: 'Help (command palette, How to)',
    text: `${t.question} ${t.words}\n${t.concept.join(' ')}\nIn Lykos: ${t.can.map(c => `${c.label} (${c.route?.where || 'the app'}): ${c.detail}`).join(' ')}` })),
];

/** A markdown file split at its headings (#, ##, ###), each part at most PASSAGE characters, named "file § heading". */
export function guideSections(name, text) {
  const out = [];
  let head = name, body = [];
  const flush = () => {
    const t = body.join('\n').trim();
    for (let i = 0; i < t.length; i += PASSAGE) out.push({ kind: 'project', id: `${name} § ${head}${i ? ` (${i / PASSAGE + 1})` : ''}`, title: head, source: `${name} § ${head}`, text: `${head}\n${t.slice(i, i + PASSAGE)}` });
    body = [];
  };
  for (const line of String(text || '').split('\n')) {
    const m = /^(#{1,3})\s+(.+)/.exec(line);
    if (m) { flush(); head = m[2].trim().slice(0, 120); } else body.push(line);
  }
  flush();
  return out;
}

/** The registration as passages: its head (registry, id, lock, departures file) and each registered field. */
function registrationEntries(state) {
  let rows = [];
  try { rows = readProjectSection(state, 'registration', { limit: 60, max: 60 }).items || []; } catch { return []; }
  return rows.flatMap((r, i) => {
    const title = r.field ? `Registration: ${r.field}` : 'Registration';
    const text = r.field ? String(r.text || '') : Object.entries(r).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n');
    const parts = [];
    for (let j = 0; j < text.length; j += PASSAGE) parts.push({ kind: 'project', id: `registration:${i}${j ? `:${j}` : ''}`, title, source: 'the registration (Protocol › Registration)', text: `${title}\n${text.slice(j, j + PASSAGE)}` });
    return parts;
  });
}

/** A path the record names that may be read as a guide: relative, inside the folder, no hidden part (.lykos, .env), a text file. */
export const safeGuidePath = p => typeof p === 'string' && p.length < 300 && !/^[\\/]|^[a-z]:/i.test(p) && /\.(md|txt)$/i.test(p)
  && p.split(/[\\/]/).every(part => part && part !== '..' && !part.startsWith('.'));

/** The files to read: the guide files and the departures file the locked plan names. */
export function guidePaths(state) {
  const departures = state?.registration?.lockedPlan?.departuresFile;
  return [...GUIDE_FILES, ...(safeGuidePath(departures) && !GUIDE_FILES.includes(departures) ? [departures] : [])];
}

// a file's passages are made once for its text: a lookup after an edit sees the new text, one before it the old
const filePassages = new Map();
async function projectFileEntries(state, readText, read = []) {
  if (!readText) return [];
  const out = [];
  for (const path of guidePaths(state)) {
    let text;
    try { text = await readText(path); } catch { continue; }
    text = typeof text === 'string' ? text : text?.text;
    if (!text) continue;
    read.push(path);
    const key = `${path}\u0000${text.length}\u0000${text.slice(0, 200)}\u0000${text.slice(-200)}`;
    if (!filePassages.has(key)) { if (filePassages.size > 32) filePassages.clear(); filePassages.set(key, guideSections(baseName(path), text)); }
    out.push(...filePassages.get(key));
  }
  return out;
}

const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** The included study a name or id names: an exact id or label first, then a label that holds every word of the name. */
export function findStudy(state, name) {
  const papers = state.papers || [], n = norm(name);
  if (!n) return null;
  const included = p => (state.fulltext?.[p.id]?.decision || state.screening?.[p.id]?.decision) === 'include';
  const pool = papers.filter(included);
  return pool.find(p => p.id === name || norm(p.label) === n) || papers.find(p => p.id === name)
    || pool.find(p => n.split(' ').every(w => norm(`${p.label} ${p.title}`).split(' ').includes(w))) || null;
}

/**
 * One study's extracted values, each with its proof: the quote of its evidence, else the note the extractor wrote (it names the page and
 * quotes the source where the value was proved there). Study-level fields first, then the outcome slots (outcome o2, arm 1). Values not
 * reported are left out unless `about` asks for them; `about` keeps the columns whose label or value holds one of its words.
 */
export function studyCard(state, paper, { about = '', limit = 30 } = {}) {
  const columns = new Map((state.templates || []).flatMap(t => (t.columns || []).map(c => [c.id, c.label])));
  const words = norm(about).split(' ').filter(w => w.length > 2);
  const cells = [];
  for (const r of cellsOf(state, { study: String(paper.id) })) {
    const v = valueOf(state, r), field = r.column, value = v?.reported;
    const slot = r.outcome ? [null, r.outcome, r.arm] : null;
    const label = `${columns.get(field) || field}${slot ? ` (${slot[1]}${slot[2] ? `, ${slot[2]}` : ''})` : ''}`;
    if (value == null || String(value).trim() === '') continue;
    const absent = v.availability === 'not_found' || /^(NR|NA|not reported)$/i.test(String(value).trim());
    if (words.length ? !words.some(w => norm(`${label} ${value}`).includes(w)) : absent) continue;
    const pf = proofOf(state, r);
    const e = pf.evidence.find(x => x.quote);
    const proof = e ? `${e.doc_id || paper.id}${e.page ? ` p.${e.page}` : ''} "${clip(e.quote, 160)}"` : pf.note ? `note: ${clip(pf.note, 150)}` : pf.rationale ? `rationale: ${clip(pf.rationale, 160)}` : 'none';
    cells.push({ slot: !!slot, column: label, value: clip(value, 200), proof });
  }
  cells.sort((x, y) => x.slot - y.slot);
  return { study: paper.label || paper.id, id: paper.id, title: clip(paper.title, 200), year: paper.year || null, doi: paper.doi || null,
    values: cells.slice(0, limit).map(({ slot, ...c }) => c), total: cells.length, ...(cells.length > limit ? { more: `${cells.length - limit} more values: pass query to narrow` } : {}),
    source: 'the extraction record; a proof is the value\'s quoted evidence or the extractor\'s note' };
}

const entriesOf = new WeakMap();
/**
 * Looks up `query` (or a `study` by name) in the kinds asked for (all by default): a few short passages with their source.
 * `readText(path)` reads a file of the project folder (the app's workspace text, or fs in Node); without it the project kind holds only
 * the registration.
 */
export async function lookupKnowledge(state, { query = '', study = '', kind = '', limit = 5 } = {}, { readText = null } = {}) {
  const kinds = KINDS.includes(kind) ? [kind] : KINDS;
  limit = Math.max(1, Math.min(8, Number(limit) || 5));
  if (study || kind === 'study') {
    const paper = findStudy(state, study || query);
    if (paper) { await loadProofs(state, paper.id); return { study: studyCard(state, paper, { about: study ? query : '' }) }; }
    // a named study that is not found ends the lookup: it never falls through to the project's files
    if (kind === 'study' || study) return { found: [], note: `No included study is named "${clip(study || query, 80)}". query_library finds a record by words.` };
  }
  if (!String(query).trim()) return { found: [], note: 'Pass query (a few words) or study (an included study\'s label).' };
  let entries = [];
  const filesRead = [];
  if (kinds.some(k => k === 'lykos' || k === 'method')) entries.push(...appEntries().filter(e => kinds.includes(e.kind)));
  if (kinds.includes('project')) {
    let reg = entriesOf.get(state);
    if (!reg) { reg = registrationEntries(state); entriesOf.set(state, reg); }
    entries.push(...reg, ...await projectFileEntries(state, readText, filesRead));
  }
  const found = searchEntries(entries, query, { limit }).map(e => ({ kind: e.kind, title: e.title, source: e.source, text: clip(e.text.slice(e.text.indexOf('\n') + 1), RETURNED) }));
  // which project files were read, so an answer (and a person reading the step) can tell a project with no guide files from one not read
  const files = kinds.includes('project') ? { project_files: filesRead.length ? filesRead : readText ? 'none found' : 'not read on this connection' } : {};
  return found.length ? { found, ...files } : { found: [], ...files, note: 'Nothing matched; try other words, another kind, or study for a study\'s facts.' };
}

