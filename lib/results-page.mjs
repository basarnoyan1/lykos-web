// The results page (plan §4.15j, "Summary page export"): one self-contained .html file that shows a project's results as the app does, read
// only, to people who do not have Lykos (the owner, 17 Nov 2026: a "lite version of the app" for the co-authors, through the shared folder).
// It holds the viewer (app/src/viewer/results-viewer.mjs, bundled once with the app by app/results-viewer-build.mjs), the app's stylesheet
// and a snapshot written here. The snapshot is a whitelist: what is named below goes in, nothing else does. Excluded records, reviewers and
// their disagreements, settings, keys, absolute paths and PDFs are never read into it. The outputs' models are rendered here, once, because a
// table can take minutes to compute (Sham's sensitivity table, 17 Nov 2026) and a person opening the page must not wait for it.
import { flowOptions } from './flow-analysed.mjs';
import { lib_screen$isIncluded as isIncluded } from "../boot.mjs";
import { analysesOf } from './study-hub.mjs';
import { citationLine } from './paper-presentation.mjs';
import { currentSpec, savedOutputEntries, withRecipePlaces, outputTitle as savedTitle } from './output-record.mjs';
import { renderOutput, linkStudies } from './output-render.mjs';
import { placeOfOutput } from './trace-links.mjs';
import { externalOutputs } from './review-state.mjs';
import { lib_journal_target$targetJournal as targetJournal } from "../boot.mjs";
import { parseDocx } from './docx.mjs';
import { lib_html$esc as esc } from "../boot.mjs";
import { reviewsOf, reviewOf, scoped } from './reviews.mjs';
import { prismaData } from './prisma-counts.mjs';
import { compile as compileStrategy } from './prisma-s.mjs';
import { meshCache } from './mesh-check.mjs';
import { lineCounts } from './query-outline.mjs';
import { ARCHIVE } from './folder-map.mjs';
import { ensureDir } from './project-folder.mjs';
import { lib_gzip$gzipText as gzipText, lib_gzip$gunzipBlob as gunzipBlob, lib_gzip$isGzip as isGzip, lib_gzip$textOf as textOf } from "../boot.mjs";
import { summaryScales } from './results-scales.mjs';
import { sectionHashes } from './results-changes.mjs';
import { yieldNow, stringifyPaced, unBase64Paced, snapshotIn, strip, compareWith } from './results-page-read.mjs';
export { stringifyPaced, unBase64Paced, snapshotIn };
import { outputStudyRefs as refsOf, figureStudy, outputTitle } from './figure-data.mjs';
import { recordSources } from './study-facets.mjs';
import { valueSources, feedsOf, amendmentsOf, declarationsOf, methodsOf, prismaSOf, checklistPart, dataPart, processPart, aiUsePart, numberCheckPart, leftOutCounts,
  authorRequestsPart, reproducePart, abbreviationsPart, listedAbbreviations } from './results-report.mjs';

export const RESULTS_STEM = 'Results page';
export const SNAPSHOT_FORMAT = 1;
/** The paper fields a study and the reader's references keep. */
export const PAPER_FIELDS = ['id', 'label', 'title', 'authors', 'year', 'journal', 'journalAbbr', 'volume', 'issue', 'pages', 'doi', 'pmid', 'reportOf'];
/** The registered manuscript's fields the reader reads (views/manuscript-registered.mjs, views/journal-preview.mjs). */
export const MANUSCRIPT_FIELDS = ['kind', 'file', 'version', 'builtAt', 'title', 'words', 'abstractWords', 'statedWords', 'sections', 'titlePage', 'journal', 'outputsFile', 'numberCheck'];
/** A path on this computer (a render's place in the app's cache, a home folder): the page keeps only its file name. */
const ABSOLUTE = /(?:\/(?:Users|home|private|var|Volumes)\/|[A-Z]:\\Users\\)[^\s"'()<>|\]]*?([^\s"'()<>|\]\/\\]+)(?=[\s"'()<>|\]]|$)/g;
export const withoutPaths = text => String(text).replace(ABSOLUTE, '$1');
const relative = p => typeof p === 'string' && p && !p.startsWith('/') && !/^[A-Za-z]:\\/.test(p) && !p.split('/').includes('..');

const pick = (o, keys) => Object.fromEntries(keys.filter(k => o?.[k] !== undefined).map(k => [k, o[k]]));
const base = p => String(p || '').split('/').pop();
/** The bytes of the Word files a snapshot keeps beside its page (`beside`), on the snapshot under this key: never in its JSON. */
export const BESIDE_BYTES = Symbol('beside bytes');
const sha256Hex = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
const norm = t => String(t || '').toLowerCase().replace(/^(?:supplementary\s+)?e?(?:table|figure)\s+s?\d+[a-z]?\.?\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** `fn` over `items`, the page's thread given back whenever a slice of about 25 ms of work has run. */
async function pacedMap(items, fn, slice = 25) {
  const out = []; let t = performance.now();
  for (const [i, x] of items.entries()) { out.push(fn(x, i)); if (performance.now() - t >= slice) { await yieldNow(); t = performance.now(); } }
  return out;
}

/** Bytes as base64, in pieces (a large file overflows String.fromCharCode's arguments). */
export function base64Of(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** The same base64, in slices of 24 KB (a multiple of 3, so the pieces join as one) with the thread given back between slices (the web view's
 *  loop over a 10 MB part held it for its whole length); Node's Buffer is made at once. */
export async function base64Paced(bytes, slice = 20) {
  if (typeof Buffer !== 'undefined') return base64Of(bytes);
  const out = []; let t = performance.now();
  for (let i = 0; i < bytes.length; i += 24576) {
    out.push(btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + 24576))));
    if (performance.now() - t >= slice) { await yieldNow(); t = performance.now(); }
  }
  return out.join('');
}

/** The registered manuscript's Word files the page shows: the manuscript, and the supplement registered with it. */
export function manuscriptDocs(e) {
  if (!e?.file || !/\.docx$/i.test(e.file)) return [];
  const supp = (e.files || []).find(f => /\.docx$/i.test(f.file) && /supplement/i.test(base(f.file)))?.file;
  return [e.file, ...(supp ? [supp] : [])];
}

/** The captions of a Word file's tables and figures: [{ place: 'eTable 3' | 'Appendix table 2', text, appendix }], a page reference ("(p 83)") left off. */
function captionsOf(blocks) {
  const out = [];
  for (const b of blocks || []) {
    const m = /^((?:Supplementary|Appendix)\s+)?(e?(?:Table|Figure)|table|figure)\s+(S?\d+[A-Za-z]?)\b\s*[.:]?\s*(.*)$/.exec(String(b.text || '').trim());
    if (m && m[4]) out.push({ place: `${m[1] || ''}${m[2]} ${m[3]}`, text: m[4].replace(/\s*\((?:pp?\.?\s*[\d–-]+)\)\s*$/, ''), appendix: !!m[1] });
  }
  return out;
}
/**
 * Where an output stands: { label, where } with where 'main', 'supplement' or '' (not placed). A caption of the manuscript or its
 * supplement that states the output's title decides (the file is what the readers read); then the place the title itself states.
 */
function placeIn(o, spec, captions) {
  const t = norm(spec.title).slice(0, 48);
  if (t.length >= 12) for (const { place, text, supplement, appendix } of captions) {
    const c = norm(text).slice(0, 48);
    if (c.length >= 12 && (c.startsWith(t) || t.startsWith(c))) return { label: place, where: supplement || appendix || /^e/.test(place) ? 'supplement' : 'main' };
  }
  const at = placeOfOutput(o);
  return at ? { label: at.label, where: at.place } : { label: '', where: '' };
}

/**
 * The searches that found the review's records, as the review reports them (lib/prisma-s.mjs, the PRISMA-S report): each database's
 * strategy as entered, with its date and how many records it gave, and the MeSH checks and line counts its Outline reads. The records it
 * retrieved are not taken (the owner, 17 Nov 2026: the queries, not their results). The same strategy run twice is shown once.
 */
export function searchesOf(s) {
  const seen = new Set(), list = [];
  for (const r of reviewsOf(s)) for (const d of compileStrategy(scoped(s, r.id)).databases || []) {
    const query = String(d.query || '').trim(), key = `${d.source}\u0000${query}`;
    if (!query || seen.has(key)) continue;
    seen.add(key);
    list.push({ source: d.source || '', name: d.fullName || d.source || '', platform: d.platform || '', version: d.version || '', kind: d.kind || '', date: d.date || '', records: d.records ?? null, query });
  }
  const text = list.map(x => x.query.toLowerCase()).join('\n');
  const mesh = Object.fromEntries(Object.entries(meshCache(s)).filter(([k]) => text.includes(String(k).toLowerCase())));
  return { list, mesh, counts: lineCounts(s) };
}

/**
 * The study-selection flow as the page draws it (views/manuscript-reader.mjs flowFigure, the read-only option): the counts and the drawing's
 * options, which the reader lays out at its column's width. The page holds no screening, so drawn from its own state every box said "n = NA"
 * (the owner, 17 Nov 2026). Counts and the reasons' words only: no record is named (prismaData is counts and lines of text). The boxes say
 * their counts in them, so they carry no hover and open nothing. Null for a PRISMA-IPD review or several reviews: the Word file's picture stands.
 */
export function flowOf(s) {
  const all = reviewsOf(s);
  if (all.length !== 1) return null;
  const r = reviewOf(s, all[0].id);
  if (r.template === 'prisma-ipd') return null;
  const st = scoped(s, r.id), data = JSON.parse(JSON.stringify(prismaData(st)));
  return { data, opts: flowOptions(st, { results: s }) };
}

/** The review question's parts, in the order a protocol states them (lib/change-file.mjs PICO). */
export const PICO_KEYS = ['population', 'intervention', 'comparator', 'outcome', 'design', 'language'];
/**
 * The Protocol section (the owner, 17 Nov 2026: "our paper name, authors list, target journal etc and inclusion exclusion criteria"): the
 * paper's title and the protocol's when it differs, the authors (name, degrees, affiliations; a placeholder is not an author), the target
 * journal, the registry entry when the paper holds one, the review question and the criteria with the codes the flow's reasons use (E1 …).
 * Each field is named: the amendments stay out (their notes are a working log that names people, chats and files), and so do the
 * scenarios, the authors' ids, ORCIDs and e-mail addresses.
 */
export function protocolOf(s) {
  const text = v => (typeof v === 'string' ? v.trim() : '');
  const p = s.protocol || {}, paper = s.paper || {}, degreesOf = a => (Array.isArray(a.degrees) ? a.degrees.join(', ') : a.degrees);   // an older author list kept them as a list (lib/declarations.mjs)
  const title = text(paper.title) || text(p.title), protocolTitle = text(p.title) && text(p.title) !== title ? text(p.title) : '';
  const authors = (Array.isArray(paper.authors) ? paper.authors : []).filter(a => a && !a.placeholder && text(a.name)).map(a => ({
    name: text(a.name), ...(text(degreesOf(a)) ? { degrees: text(degreesOf(a)) } : {}),
    affiliations: (Array.isArray(a.affiliations) ? a.affiliations : []).map(text).filter(Boolean) }));
  const question = Object.fromEntries(PICO_KEYS.map(k => [k, text(p.pico?.[k])]).filter(([, v]) => v));
  const criteria = (Array.isArray(p.criteria) ? p.criteria : []).filter(c => c && text(c.text) && ['include', 'exclude'].includes(c.kind))
    .map(c => ({ id: String(c.id ?? '').trim(), kind: c.kind, text: text(c.text), stage: c.stage === 'ft' ? 'ft' : 'ta' }));
  return { title, protocolTitle, authors, journal: targetJournal(s) || '', registration: text(paper.registration), question, criteria };
}

/** The numbers a cell's text holds, as the check writes them ("−0.46" is "-0.46"). */
const numsOf = t => [...String(t ?? '').replace(/[−–](?=\d)/g, '-').replace(/(\d)\u00b7(?=\d)/g, '$1.').matchAll(/(?<![A-Za-z\d.])-?\d+(?:\.\d+)?(?![A-Za-z\d])/g)].map(m => m[0]);   // not a code's digits ("S38")   // lint-allow-dot: reads a decimal point as the Lancet prints it ("0·34")
const magnitude = n => Math.abs(Number(n));   // a check may omit the printed sign
const reEsc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORDS = t => new Set((String(t || '').toLowerCase().normalize('NFKD').match(/[a-z]{4,}/g) || []).filter(w => !STOP.has(w)));
const STOP = new Set(['with', 'from', 'that', 'this', 'were', 'than', 'their', 'which', 'have', 'into', 'over', 'each', 'both', 'only', 'also', 'more', 'other']);
const agreesWith = (context, line) => { const a = WORDS(context), b = WORDS(line); for (const w of a) if (b.has(w)) return true; return false; };
/** A results table row's cells: "; " outside parentheses ("S47-PD; Analysis: Parkinson's disease (recorded; post hoc); …"). */
function cellsOf(text) {
  const out = []; let depth = 0, at = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++; else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ';' && text[i + 1] === ' ' && !depth) { out.push(text.slice(at, i)); at = i + 2; }
  }
  out.push(text.slice(at));
  return out.map(x => x.trim());
}
/** An analysis's code as a results row's first cell ("S38", "S47-NOPD", "EGGER1"). */
const CODE = /^[A-Z]{1,6}\d+[A-Z\d]*(?:-[A-Z\d]+)*$/;
/** A number that is not a result: a year, or a page, section or chapter number ("appendix p 153", "pp 12–14", "section 4"). */
function notAResult(row) {
  if (/^(?:19|20)\d\d$/.test(row.number)) return true;
  return new RegExp(`(?:\\b(?:pp?|pages?|sections?|chapters?)\\.?|\u00a7)\\s*(?:\\d+\\s*[\u2013-]\\s*)?${reEsc(row.number)}(?![\\d.])`, 'i').test(row.context || '');
}
/**
 * The number check as the page's cards read it (plan §4.15j, "Hover"): a number keeps its dotted mark only when its card can say in words
 * what it is. A results number: the line of the analysis results it was read from (its section, then the line). A table's or figure's
 * number: the quantity (the column), the row, and the output it is in, when the page's own copy of the output holds it in one cell. The
 * rest lose the mark: a year or a page number, a number found by value only or in more than one place, one from a table the page leaves
 * out, a dataset, the record, a search or a file (the card could only name a file or an id). What stays carries its card and its place;
 * the run ids, value ids, the results' other lines and the check's own text are not kept.
 */
export function numberCardsOf(check, outputs) {
  const steps = numberCardSteps(check, outputs);
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}
/** Yield between lines while indexing and between rows while making cards. */
export async function numberCardsPaced(check, outputs, { slice = 25, pause = yieldNow } = {}) {
  const steps = numberCardSteps(check, outputs);
  let start = performance.now(), result = steps.next();
  while (!result.done) {
    if (performance.now() - start >= slice) { await pause(); start = performance.now(); }
    result = steps.next();
  }
  return result.value;
}
// Each results line appears once per magnitude, in its original order for ties.
function* indexNumberLines(lines, numsIn) {
  const index = new Map();
  for (const [i, line] of lines.entries()) {
    for (const text of numsIn(line.text)) {
      const key = magnitude(text), matches = index.get(key);
      if (!matches) index.set(key, [i]);
      else if (matches.at(-1) !== i) matches.push(i);
    }
    yield;
  }
  return index;
}
function* numberCardSteps(check, outputs) {
  const byId = new Map(outputs.map(o => [o.id, o])), lines = check.lines || [];
  const numsMemo = new Map();
  const numsIn = value => {
    const text = String(value ?? '');
    if (!numsMemo.has(text)) numsMemo.set(text, numsOf(text));
    return numsMemo.get(text);
  };
  const holds = (text, n) => numsIn(text).some(x => x === n || magnitude(x) === magnitude(n));
  let linesByNumber;
  // the results line a number was read from: of the lines that hold it, the one holding most of the other numbers of its words (as the
  // reader's resultLine), the check's own on a tie within a section; none when lines of different sections tie (no card beats a wrong one)
  const lineOf = r => {
    const near = numsIn(r.context).filter(x => x !== r.number);
    let best = -1, top = [];
    for (const i of linesByNumber.get(magnitude(r.number)) || []) {
      const k = near.filter(x => holds(lines[i].text, x)).length;
      if (k > best) { best = k; top = [i]; } else if (k === best) top.push(i);
    }
    // none, too, when its sentence has other numbers and no line holds any of them ("101 studies" is not a sensitivity line's 101 trials)
    if (!top.length || (near.length && !best)) return null;
    if (new Set(top.map(i => lines[i].section)).size > 1) return null;
    return lines[top.includes(r.source.line) ? r.source.line : top[0]];
  };
  const card = r => {
    if (r.source?.kind === 'results') {
      const l = lineOf(r);
      // a line that names the code or a file is the run's own account of itself, not a result
      if (!l || /\b[\w-]+\.(?:mjs|js|md|json|csv|R|py)\b|\blib\/|\brun \d{4}-\d\d-\d\d/i.test(l.text)) return null;
      // the words around the number in the text and the line's own must meet: a count on the title page ("Tables: 3") is not the line
      // of the results that holds a 3 (the check matched some by their value)
      if (!agreesWith(r.context, `${l.section} ${l.text}`)) return null;
      const title = l.section || 'Analysis results', parts = cellsOf(l.text);
      // a table's row ("Movement disorder; Trials extracted: 31; …"): its first cell and the cells that hold the number; a row whose first
      // cell is the analysis's code ("S47-PD") is named by its Analysis cell
      if (parts.length > 2 && parts.slice(1).every(x => x.includes(': '))) {
        const named = CODE.test(parts[0]) ? parts.find(x => /^Analysis: /.test(x))?.slice(10) : parts[0];
        const hit = parts.slice(1).filter(x => !/^Analysis: /.test(x) && holds(x.slice(x.indexOf(': ') + 2), r.number));
        return hit.length && named ? { title, lines: [named, ...hit.slice(0, 3)] } : null;
      }
      if (CODE.test(parts[0])) return null;
      return { title, lines: [l.text.length > 240 ? `${l.text.slice(0, 239)}\u2026` : l.text] };
    }
    if (r.source?.kind !== 'output') return null;
    const o = byId.get(r.source.id), res = o?.model?.result, rows = res?.rows || [], cols = res?.columns || [];
    if (!rows.length) return null;
    let at = r.source.cell && holds(rows[r.source.cell.row]?.[r.source.cell.col], r.number) ? r.source.cell : null;
    if (!at) {
      // the check's cell is the build's file's; else the one cell of the page's copy that holds the number
      const hits = [];
      rows.forEach((row, i) => (Array.isArray(row) ? row : []).forEach((v, j) => { if (holds(v, r.number)) hits.push({ row: i, col: j }); }));
      if (hits.length !== 1) return null;
      at = hits[0];
    }
    const quantity = cols[at.col]?.label, label = String(rows[at.row]?.[0] ?? '').trim();
    if (!at.col || !quantity || !label) return null;
    return { title: quantity, lines: [label, `${o.place?.label ? `${o.place.label}. ` : ''}${o.title}`], out: o.id };
  };
  const rows = [];
  for (const r of check.rows || []) {
    if (r.status === 'matched' && r.place && !notAResult(r) && !/by value only/i.test(r.source?.text || '')) {
      if (r.source?.kind === 'results' && !linesByNumber) linesByNumber = yield* indexNumberLines(lines, numsIn);
      const c = card(r);
      if (c) rows.push({ n: r.n, file: r.file, number: r.number, status: r.status, place: pick(r.place, ['file', 'block', 'at', 'len']), source: { kind: r.source.kind, text: '' }, card: c });
    }
    yield;
  }
  return { ...pick(check, ['kind', 'v', 'built']), files: (check.files || []).map(f => ({ name: f.name })), runs: {}, lines: [], rows, counts: { matched: rows.length }, cross: null };
}

/** The change syntheses the saved outputs read (the `syntheses` and `effects` sources), made first, off the page's thread where the app has a
 *  worker (lib/change-run.mjs): on Sham, fitting them on the page's thread held it for 40 s (17 Nov 2026). */
async function synthesesReady(s) {
  const parts = new Set();
  for (const o of s.outputs || []) { const from = currentSpec(o)?.query?.from; if (from === 'syntheses') parts.add('table'); else if (from === 'effects') parts.add('effects'); }
  if (s.synthesis?.change) parts.add('list');   // the Methods as run list each pooled result (lib/results-report.mjs methodsOf)
  if (!parts.size) return;
  const run = await import('./change-run.mjs');
  for (const part of parts) await run.changeReady(s, part);
}

/** A study's label as the tables write it, for comparing ("Herrman 2019†", "Bourilhon 2022b", "Without Abelson 2005" name Herrman 2019, Bourilhon 2022, Abelson 2005). */
const studyKey = label => { const m = /([\p{L}\d'’-]+)\s+((?:19|20)\d\d)[a-z]?\b/u.exec(String(label || '').replace(/[†‡*§]/g, '')); return m ? `${m[1]} ${m[2]}`.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase() : ''; };   // the surname and year: "Without Abelson 2005" is Abelson 2005
/** Whether a table's rows are studies, most of them not included (a table of removed or awaiting records written from a dataset, whose rows name no record). */
function listsOthers(m, incLabels) {
  const col = (m?.result?.columns || []).findIndex(c => /^(study|trial|record)$/i.test(c.id) || /^(study|trial|record)$/i.test(c.label || ''));
  const rows = m?.result?.rows || [];
  if (col < 0 || rows.length < 3) return false;
  const keys = rows.map(r => studyKey(r[col])).filter(Boolean);
  return keys.length >= rows.length / 2 && keys.filter(k => !incLabels.has(k)).length > keys.length / 2;
}

/** Up to six authors as a reference lists them, then "et al.". */
function authorsOf(p) {
  const all = (Array.isArray(p.authors) ? p.authors : String(p.authors || '').split(/\s*;\s*|\s+and\s+/)).map(a => String(a?.name ?? a).trim()).filter(Boolean);
  return `${all.slice(0, 6).join(', ')}${all.length > 6 ? ', et al.' : ''}`;
}

/** The refs of a rendered output's rows, flat: the paper ids its rows or points stand on. */

/**
 * The snapshot of project state `s` the results page shows. `read(rel)` reads a file of the project's folder (bytes, or null); `progress(done,
 * total, what)` hears each output as it is rendered; `about` adds { commit } and the like to the header. Answers the snapshot object.
 */
export async function resultsSnapshot(s, { read = async () => null, progress = () => {}, about = {}, now = new Date(), onModel = null } = {}) {
  const papers = s.papers || [], included = papers.filter(p => isIncluded(s, p.id)), incIds = new Set(included.map(p => p.id));
  // a study is a report that is not a companion of another included report; its companions stand under it
  const studies = included.filter(p => !(p.reportOf && incIds.has(p.reportOf)));
  // the outputs, rendered once: the change syntheses first, off the page's thread where the app has a worker (lib/change-run.mjs)
  await synthesesReady(s).catch(() => {});
  const ext = externalOutputs(s).manuscript || null, docs = manuscriptDocs(ext);
  const files = {}, captions = [];
  let listed = [];   // the manuscript's own Abbreviations section (lib/results-report.mjs listedAbbreviations)
  // the manuscript is in the page; the supplement is a file beside it (work queue row 77: Sham's, 11.5 MB of base64 with its pictures, took
  // the page over its ceiling), written with the page (writeResultsPage) and opened from it; its captions still place the outputs
  const beside = {}, besideBytes = {};
  for (const rel of docs) {
    const bytes = await read(rel).catch(() => null);
    if (!bytes) continue;
    let blocks = null;
    try { ({ blocks } = await parseDocx(bytes)); } catch { /* the captions only place the outputs */ }
    if (rel === docs[0]) files[rel] = await base64Paced(bytes);
    else {
      beside[rel] = { name: base(rel), size: bytes.length, sha256: await sha256Hex(bytes), sections: sectionHashes(blocks) };
      besideBytes[rel] = bytes;
    }
    if (!blocks) continue;
    for (const c of captionsOf(blocks)) captions.push({ ...c, supplement: rel !== docs[0] });
    if (rel === docs[0]) listed = listedAbbreviations(blocks);
  }
  // what the App view's marks read (views/manuscript-reader.mjs sourcesOf): the number check (each number and the source it rests on, the
  // dotted marks whose card says so), the build's map of outputs and the output log; every path in them cut to its file name
  // the check's table (.md) is left out: the structured check alone places the marks, and only the numbers it can name (numberCardsOf)
  const nc = ext?.numberCheck, extra = [nc?.structured?.file, ext?.outputsFile, '.lykos/outputs.json'].filter(relative);
  let checkBytes = null, built = {};   // the build's map of outputs: each output's place in the paper ("Figure 2", "Appendix table 4"), the paper's own numbering
  for (const rel of extra) {
    const bytes = await read(rel).catch(() => null);
    if (!bytes) continue;
    if (rel === ext?.outputsFile) try { built = JSON.parse(await textOf(bytes)) || {}; } catch { /* the captions place them */ }
    if (rel === nc?.structured?.file) { checkBytes = bytes; continue; }
    const gz = isGzip(bytes), clean = withoutPaths(await textOf(bytes));
    files[rel] = await base64Paced(gz ? new Uint8Array(await (await gzipText(clean)).arrayBuffer()) : new TextEncoder().encode(clean));
  }
  const saved = savedOutputEntries(s).filter(o => currentSpec(o)), outputs = [];
  for (const [i, o] of saved.entries()) {
    const spec = withRecipePlaces(currentSpec(o), built);
    progress(i, saved.length, spec.title || savedTitle(o));
    await yieldNow();
    let model = null, error = '';
    // `onModel` takes the live model too: Export summary page's files are drawn from it, not from a second render (lib/results-files.mjs)
    try { const live = renderOutput(s, spec); model = withoutCellKeys(JSON.parse(JSON.stringify(linkStudies(live, included)))); onModel?.(o.id, spec, live); } catch (err) { error = err?.message || String(err); }
    const at = String(built[o.id]?.place || '');
    const place = at ? { label: at, where: /^(?:Table|Figure)\b/.test(at) ? 'main' : 'supplement' } : placeIn(o, spec, captions);
    outputs.push({ id: o.id, title: outputTitle(spec, savedTitle(o)), kind: spec.kind === 'chart' ? 'figure' : 'table', place, model, ...(error ? { error } : {}) });
  }
  progress(saved.length, saved.length, '');
  // a table that lists records the review did not include (excluded at full text, removed by an amendment, awaiting classification) stays
  // out of the page, though the paper's appendix prints it (the owner, 17 Nov 2026, "Leave them out")
  const known = new Set(papers.map(p => p.id)), leftOut = [], leftModels = [];
  const incLabels = new Set(included.map(p => studyKey(p.label)).filter(Boolean));
  for (let i = outputs.length - 1; i >= 0; i--) {
    const m = outputs[i].model;
    if ([...refsOf(m)].some(id => known.has(id) && !incIds.has(id)) || listsOthers(m, incLabels)) { const o = outputs.splice(i, 1)[0]; leftOut.unshift(o.title); leftModels.unshift(o); }
  }
  // the number check, now that the page's outputs are known: each number it keeps carries its card (numberCardsOf)
  if (checkBytes) try {
    const cards = await numberCardsPaced(JSON.parse(await textOf(checkBytes)), outputs);
    files[nc.structured.file] = await base64Paced(new Uint8Array(await (await gzipText(withoutPaths(JSON.stringify(cards)))).arrayBuffer()));
  } catch { /* no marks: a check that does not read */ }
  await yieldNow();
  const usedBy = new Map(outputs.map(o => [o.id, refsOf(o.model)]));
  const studyOf = p => {
    const companions = included.filter(x => x.reportOf === p.id).map(x => ({ label: x.label || x.title || '', title: x.title || '' }));
    const ids = [p.id, ...included.filter(x => x.reportOf === p.id).map(x => x.id)];
    return {
      ...pick(p, ['id', 'label', 'title', 'year', 'doi', 'pmid', 'journal']), citation: citationLine(p), companions,
      // where its records came from (the paper and its other reports), which the page's Found in filter groups (lib/study-facets.mjs)
      sources: [...new Set([p, ...included.filter(x => x.reportOf === p.id)].flatMap(recordSources))],
      // the included paper's own abstract and authors, as it was published (the owner, 17 Nov 2026: "include the abstracts as well")
      authors: authorsOf(p), abstract: String(p.abstract || '').trim(),
      ...figureStudy(s, p),   // values (each row's field: the column, its outcome entry and arm, which the study page lays out) and rob
      analyses: [...new Set(analysesOf(s, p).used.map(({ o }) => o.name).filter(Boolean))],
      outputs: outputs.filter(o => ids.some(id => usedBy.get(o.id)?.has(id))).map(o => o.id),
    };
  };
  // the Scales (lib/results-scales.mjs): read from the change synthesis' rows and the app's scale modules, nothing fitted, in a task of its own
  await yieldNow();
  const studyRows = await pacedMap(studies, studyOf);
  await yieldNow();
  // each value's check, and the quotes of those that feed an analysis, a table or a figure, in a part of their own (read when a source opens)
  const sources = await valueSources(s, studyRows, { feeds: feedsOf(s, outputs) });
  const studyIdOf = new Map(included.map(p => [p.id, p.reportOf && incIds.has(p.reportOf) ? p.reportOf : p.id]));
  // the report's parts (lib/results-report.mjs): each alone, so one that cannot be made leaves the others
  const part = async f => { await yieldNow(); try { return f(); } catch { return null; } };   // a task of its own for each part, none holding the thread with the next
  const changes = s.synthesis?.change ? await import('./change-run.mjs').then(m => m.changeListNow(s)).catch(() => null) : null;
  const later = async f => { await yieldNow(); try { return await f(); } catch { return null; } };
  const report = { amendments: await part(() => amendmentsOf(s)), declarations: await part(() => declarationsOf(s)), methods: await part(() => methodsOf(s, changes || [])), prismaS: await part(() => prismaSOf(s)),
    checklist: await later(() => checklistPart(s)), data: await later(() => dataPart(s, incIds)), process: await later(() => processPart(s)), aiUse: await later(() => aiUsePart(s)),
    numberCheck: await later(() => numberCheckPart(s)), leftOut: await part(() => leftOutCounts(leftModels)), requests: await part(() => authorRequestsPart(s)),
    reproduce: await part(() => reproducePart(s, outputs, built)) };
  let scales = null;
  await yieldNow();
  try { scales = summaryScales(s, { studyOf: id => studyIdOf.get(id) || null, outputs }); } catch { /* the page holds no Scales */ }
  // Explore's rows (plan §4.15j, lib/results-explore.mjs)
  let explore = null;
  await yieldNow();
  try { explore = await (await import('./results-explore.mjs')).explorePart(s, studyIdOf); } catch { /* the page has no Explore */ }
  // the run's list of analyses, its figures and its design power (plan §4.15j "Syntheses", lib/results-syntheses.mjs)
  let syntheses = null;
  await yieldNow();
  try { syntheses = await (await import('./results-syntheses.mjs')).synthesesPart(s, changes, studyIdOf); } catch { /* the page has no Syntheses */ }
  // the Advisor's advice (plan §4.15j "Advisor", lib/results-advisor.mjs)
  let advisor = null;
  await yieldNow();
  try { advisor = await (await import('./results-advisor.mjs')).advisorPart(s); } catch { /* the page has no Advisor */ }
  // the meeting decks' slides the page can draw, and the gap questions' answers (plan §4.15j "Slides", lib/results-deck.mjs)
  let deck = null;
  await yieldNow();
  try {
    const inputs = s.synthesis?.change ? (await import('./change-records.mjs')).changeInputs(s) : null;
    deck = (await import('./results-deck.mjs')).deckPart(s, new Set(outputs.map(o => o.id)), inputs?.rows ? inputs : null);
  } catch { /* the page has no Slides */ }
  // the abbreviations the page's own text uses: its analyses, its tables' titles and columns, its scales and the manuscript's own list
  const words = [JSON.stringify(report.methods || ''), ...outputs.map(o => `${o.title} ${(o.model?.result?.columns || []).map(c => c.label || '').join(' ')}`)].join('\n');
  report.abbreviations = await part(() => abbreviationsPart({ text: words, analyses: report.methods?.analyses || [], scales: scales?.list || [], listed }));
  const reg = ext && { ...pick(ext, MANUSCRIPT_FIELDS), ...(relative(ext.numberCheck?.file) ? {} : { numberCheck: undefined }), ...(relative(ext.outputsFile) ? {} : { outputsFile: undefined }), files: (ext.files || []).filter(f => /\.docx$/i.test(f.file || '')).map(f => ({ file: f.file })) };
  return {
    format: SNAPSHOT_FORMAT,
    about: { project: s.project?.name || 'Project', generated: now.toISOString(), journal: targetJournal(s), manuscript: ext ? { file: base(ext.file), version: ext.version || '' } : null,
      studies: studies.length, reports: included.length, outputs: outputs.length, leftOut: leftOut.length, ...about },
    studies: studyRows,
    sourceCounts: sources.counts,
    searches: searchesOf(s),
    outputs,
    flow: flowOf(s),
    protocol: protocolOf(s),
    scales,
    ...(explore ? { explore } : {}),
    ...(syntheses ? { syntheses } : {}),
    ...(advisor ? { advisor } : {}),
    ...(deck ? { deck } : {}),
    report,
    // what the Manuscript page's reader reads of the state (views/manuscript-reader.mjs): the target journal, the title page, the saved
    // outputs' definitions (live figures), the registration and the included papers (its references)
    state: {
      project: { name: s.project?.name || '', journals: (s.project?.journals || []).slice(0, 1) },
      paper: { title: s.paper?.title || '', journal: s.paper?.journal || '', authors: (s.paper?.authors || []).map(a => pick(a, ['name', 'degrees', 'affiliations'])) },
      outputs: saved.filter(o => outputs.some(x => x.id === o.id)).map(o => ({ id: o.id, versions: [{ n: o.versions.at(-1).n || 1, spec: currentSpec(o) }] })),
      externalOutputs: reg ? { manuscript: reg } : {},
      papers: included.map(p => pick(p, PAPER_FIELDS)),
    },
    files,
    ...(Object.keys(beside).length ? { beside } : {}),
    sources: sources.quotes,
    [BESIDE_BYTES]: besideBytes,
  };
}

const gz = async text => new Uint8Array(await (await gzipText(text)).arrayBuffer());
/** The parts a page holds, each gzip and base64 in an element of its own: the stylesheet, the snapshot (JSON) and the viewer's script. */
export const PARTS = ['rv-css', 'rv-data', 'rv-js'];
/** The parts the viewer inflates when it needs them (window.__lykosPart): the values' quotes, `snapshot.sources`. */
export const LATER = ['rv-ev'];
// The page's one script of its own: it inflates the three parts (DecompressionStream: Chrome 80, Firefox 113, Safari 16.4) and runs the
// viewer as an inline script, which its policy allows; a browser without it is told so. Not from a blob: WebKit refuses a blob:null URL
// from a file:// page now and then ("Cannot load blob:null/… due to access control checks", the sweep under load, 17 Nov 2026), and an
// inline script fetches nothing. The parts are fed to the DecompressionStream as bytes, not read through a Blob (lib/inflate.mjs inflated).
const LOADER = `(async()=>{const t=id=>{const s=atob(document.getElementById(id).textContent.trim()),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);const d=new DecompressionStream('gzip'),w=d.writable.getWriter();w.write(b).catch(()=>{});w.close().catch(()=>{});return new Response(d.readable).text()};const[c,d,j]=await Promise.all(${JSON.stringify(PARTS)}.map(t));const st=document.createElement('style');st.textContent=c;document.head.append(st);window.__lykosResults=d;window.__lykosPart=id=>document.getElementById(id)?t(id):Promise.resolve('');const s=document.createElement('script');s.textContent=j+'\\n//# sourceURL=results-viewer.js';document.body.append(s)})().catch(()=>{document.body.textContent='This page needs a browser from 2023 or later: Chrome, Edge, Firefox, or Safari 16.4.'})`;


/**
 * The page: the viewer's script, the app's stylesheet with the journal style's after it, and the snapshot, each compressed, in one file.
 * Its policy lets nothing load: every font and picture is in the file, and the script runs inline from the part the page inflates.
 * Answers { html, sizes } (the bytes each part takes in the file).
 */
export async function resultsPage({ js, css, journalCss = '', neuro = '', snapshot }, memo = null) {
  const a = snapshot.about || {}, title = `${a.project || 'Project'}: results`;
  const { sources = {}, ...data } = snapshot;
  // `memo`: a part made again only when what it is made from changed (resultsPageFile's ceiling rounds: the viewer's script and the
  // addon's never change, the stylesheet and the quotes once each)
  const made = async (id, from, text) => {
    if (memo?.has(id) && memo.get(id)[0] === from) return memo.get(id)[1];
    const b64 = await base64Paced(await gz(await text()));
    memo?.set(id, [from, b64]);
    return b64;
  };
  const sheet = journalCss ? `${css}\n${journalCss}` : css;
  const parts = { 'rv-css': await made('rv-css', sheet, () => sheet), 'rv-data': await base64Paced(await gz(await stringifyPaced(data))), 'rv-js': await made('rv-js', js, () => js),
    'rv-ev': await made('rv-ev', sources, () => stringifyPaced(sources)) };
  const ids = [...PARTS, ...LATER];
  if (neuro) { parts['rv-neuro'] = await made('rv-neuro', neuro, () => neuro); ids.push('rv-neuro'); }
  const csp = "default-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'";
  const html = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="generator" content="Lykos${a.commit ? ` ${esc(a.commit)}` : ''}">`
    + `<title>${esc(title)}</title></head><body>`
    + ids.map(id => `<script type="application/octet-stream" id="${id}">${parts[id]}</script>`).join('')
    + `<script>${LOADER}</script></body></html>\n`;
  return { html, sizes: Object.fromEntries(ids.map(id => [id, parts[id].length])) };
}

/**
 * The journal style's sheet for the target journal, with its own faces as data: URLs: the Journal view of the manuscript sets the pages in
 * them. Only the faces the style names go in (a family is about 150 KB). Empty when no style lays out the target journal.
 */
export async function journalSheet(s, asset = appAsset) {
  const { loadJournalStyles, journalStyleFor } = await import('./addons.mjs');
  await loadJournalStyles().catch(() => []);
  const style = journalStyleFor({ journal: targetJournal(s), profile: externalOutputs(s).manuscript?.journal?.profile || '' });
  if (!style) return '';
  const families = new Set((style.fonts || []).map(f => /'([^']+)'|"([^"]+)"/.exec(f)).filter(Boolean).map(m => m[1] || m[2]));
  const faces = [];
  for (const m of String(await asset('addons/journals/fonts.css')).matchAll(/@font-face\s*\{[^}]*\}/g)) {
    const fam = /font-family:\s*['"]([^'"]+)['"]/.exec(m[0])?.[1];
    if (!families.has(fam)) continue;
    let face = m[0];
    for (const u of [...face.matchAll(/url\('([^']+)'\)/g)]) face = face.replace(u[0], `url("data:font/woff2;base64,${base64Of(await asset(`addons/journals/${u[1]}`, 'bytes'))}")`);
    faces.push(face);
  }
  return `${faces.join('\n')}\n${await asset(`addons/journals/${style.stylesheet || 'journals.css'}`)}`;
}

/**
 * The results page of project state `s` as one file: { bytes, what, snapshot }. `read` reads the project's folder and `asset` the app's
 * files (both default to the app's own: the open folder, the build beside this module); `progress` and `about` are resultsSnapshot's.
 */
export async function resultsPageFile(s, { read = folderRead, asset = appAsset, progress = () => {}, about = {}, ceiling = PAGE_CEILING, onModel = null } = {}) {
  // the build the page was made with (app/build.mjs app-info.json), when the caller does not say
  if (!about.commit) about = { ...about, commit: await Promise.resolve(asset('app-info.json')).then(x => JSON.parse(x).commit || '').catch(() => '') };
  const { addonsOff } = await import('./addons.mjs');
  const snapshot = await resultsSnapshot(s, { read, progress, about, onModel });
  const [js, css, journal, neuro] = await Promise.all([
    asset(VIEWER_FILES.js), asset(VIEWER_FILES.css), journalSheet(s, asset).catch(() => ''),
    !addonsOff().has('neuro') && snapshot.studies.length
      ? Promise.resolve().then(() => asset(VIEWER_FILES.neuro)).catch(() => '') : '',
  ]);
  // the page stays under its ceiling (the owner, 18 Nov 2026: "dont make the html size too high"): what goes first when it does not fit
  // is fixed, and the page says what went (about.cut)
  let journalCss = journal, page = null;
  const cut = [], steps = [
    ['The quotes of the values', () => { snapshot.sources = {}; snapshot.sourceCounts = { ...snapshot.sourceCounts, unquoted: (snapshot.sourceCounts?.unquoted || 0) + (snapshot.sourceCounts?.quoted || 0), quoted: 0 }; for (const st of snapshot.studies) for (const g of st.values) for (const r of g.rows) if (r.c?.[4] === 1) r.c[4] = 0; }],
    ['The study-level data files', () => { if (snapshot.report?.data) snapshot.report.data = snapshot.report.data.map(({ csv, ...d }) => d); }],
    ["The target journal's typefaces", () => { journalCss = journalCss.replace(/@font-face\s*\{[^}]*\}/g, ''); }],
  ];
  const memo = new Map();
  for (;;) {
    snapshot.about.digest = await contentDigest(snapshot);
    page = await resultsPage({ js, css, journalCss, neuro, snapshot }, memo);
    if (page.html.length <= ceiling || cut.length === steps.length) break;
    const step = steps[cut.length];
    step[1](); cut.push(step[0]); snapshot.about.cut = [...cut];
  }
  const { html, sizes } = page;
  const a = snapshot.about, parts = [`${a.studies} studies`, `${a.outputs} tables and figures`, a.manuscript ? `manuscript ${a.manuscript.version || a.manuscript.file}` : 'no manuscript'];
  return { bytes: new TextEncoder().encode(html), what: parts.join(', '), snapshot, sizes };
}

/** The largest page written (bytes): Sham's is 13.4 MB (18 Nov 2026); past it, parts go in a fixed order (resultsPageFile). */
export const PAGE_CEILING = 16_000_000;
/** The snapshot's content digest, as the page's "Cite this snapshot" line gives it: SHA-256 of the snapshot without its date, build and
 *  digest, the first 16 hex digits. */
export async function contentDigest(snapshot) {
  const bytes = new TextEncoder().encode(await stringifyPaced(strip(snapshot)));
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return [...d.slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
}
/** The page with a part of its own before the loader (gzip, base64), put in as the page is written: the same bytes when it holds it already. */
async function withPart(bytes, id, value) {
  const html = typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes);
  const part = `<script type="application/octet-stream" id="${id}">${base64Of(await gz(JSON.stringify(value)))}</script>`;
  const out = html.replace(new RegExp(`<script type="application/octet-stream" id="${id}">[^<]*</script>`), '').replace('<script>(async()=>', `${part}<script>(async()=>`);
  return new TextEncoder().encode(out);
}
/** The page with what changed since the page it replaces (lib/results-changes.mjs), part `rv-chg`. */
export const withChanges = (bytes, changes) => withPart(bytes, 'rv-chg', changes);

/**
 * Writes the Word files kept beside the page (the supplement) into `folder`, where a page named `stem` opens them; answers { bytes, written }:
 * the page with where each is (part `rv-bes`: path in the snapshot -> the address beside the page). A folder that holds the file itself at
 * the same place (the project's own) gets no copy; else "<stem> supplement.docx", written only when it is not there already as it is.
 */
export async function writeBeside(folder, bytes, snapshot, stem) {
  const files = snapshot?.[BESIDE_BYTES] || {}, at = {}, written = [];
  if (!Object.keys(files).length) return { bytes, written };
  const same = async (rel, b) => {
    const st = await folder.stat(rel).catch(() => null);
    if (!st?.exists || st.dir || st.size !== b.length) return false;
    const was = await folder.read(rel).catch(() => null);
    return !!was && was.length === b.length && was.every((x, i) => x === b[i]);
  };
  for (const [rel, b] of Object.entries(files)) {
    if (await same(rel, b)) { at[rel] = rel; continue; }
    const to = `${stem} supplement.docx`;
    if (!await same(to, b)) { if ((await folder.stat(to).catch(() => null))?.exists) await folder.replaceBytes(to, b); else await folder.writeBytes(to, b); written.push(to); }
    at[rel] = to;
  }
  return { bytes: await withPart(bytes, 'rv-bes', at), written };
}

export const VIEWER_FILES = { js: 'results-viewer.js', css: 'results-viewer.css', neuro: 'viewer/results-study-targets.js' };
/** The app's own files beside dist's lib/ (the viewer, the addons), as text or bytes: what a shell's export passes as `asset` instead. */
async function appAsset(rel, as = 'text') {
  const r = await fetch(new URL(`../${rel}`, import.meta.url));
  if (!r.ok) throw new Error(`${rel} is not in this build of Lykos`);
  return as === 'bytes' ? new Uint8Array(await r.arrayBuffer()) : r.text();
}
/** The current project's folder, read only, for the manuscript's Word files. */
async function folderRead(rel) { const { activeFolder } = await import('./projects.mjs'); const f = activeFolder(); return f?.read ? f.read(rel) : null; }

/**
 * lib/results-page-read.mjs compareWith of the page in the folder (`oldBytes`) and the new page, in a module worker (lib/results-page-worker.mjs)
 * when one can be had: the old page's snapshot is one JSON.parse that cannot be sliced, and the compare and the changes half a second more of
 * the page's thread (row 66 (d), 24 Nov 2026). The worker reads the new page's snapshot from its bytes, as the next compare will read it;
 * without a worker (Node, a failed start) the same is done here with the snapshot held.
 */
async function comparedOffThread(oldBytes, bytes, snapshot, opts) {
  const text = b => typeof b === 'string' ? b : new TextDecoder().decode(b);
  if (typeof Worker === 'undefined' || typeof document === 'undefined') return compareWith(text(oldBytes), text(bytes), { snapshot, ...opts });
  let worker = null;
  try {
    worker = new Worker(new URL('./results-page-worker.mjs', import.meta.url), { type: 'module' });
    const asBytes = b => typeof b === 'string' ? new TextEncoder().encode(b) : b.slice();   // a copy of each, given to the worker whole
    const old = asBytes(oldBytes), now = asBytes(bytes);
    return await new Promise((resolve, reject) => {
      worker.onmessage = e => e.data?.error ? reject(new Error(e.data.error)) : resolve(e.data.value);
      worker.onerror = e => { e.preventDefault?.(); reject(new Error(e.message || 'the compare worker failed')); };
      worker.postMessage({ old, now, ...opts }, [old.buffer, now.buffer]);
    });
  } catch { return compareWith(text(oldBytes), text(bytes), { snapshot, ...opts }); }
  finally { worker?.terminate(); }
}

/** The day and minute a page was saved, in this computer's time, as its file name carries it: "2026-11-17 1703" (a colon is no file name's). */
export function savedStamp(iso) {
  const d = new Date(iso), two = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}`;
}
const PAGE_NAME = /^(.+ summary) (?:\d{4}-\d{2}-\d{2} \d{4}|v\d+)\.html$/i;

/**
 * Writes the page into the top of the project's folder (the owner, 17 Nov 2026: "Sham summary", in the folder itself, "named with the save
 * datetime … easier to track"): "<stem> <date> <time>.html", then the page before it moved to Old versions/, so the folder holds one.
 * The stem is the one already there ("<anything> summary <date or vN>.html"), else `stem`, else "<project> summary". A page whose data is the
 * current page's (only its date or the build differ) and whose viewer is the same is not written again. Answers { written, archived, unchanged }.
 */
export async function writeResultsPage(folder, { bytes, snapshot }, { stem = '', project = '' } = {}) {
  const names = (await folder.list('')).filter(e => !e.dir).map(e => e.name);
  const pages = names.filter(n => PAGE_NAME.test(n)).sort();
  const kept = pages.map(n => PAGE_NAME.exec(n)[1]).at(-1);
  const name = stem || kept || `${String(project || 'Project').replace(/[\\/:*?"<>|]+/g, ' ').trim()} summary`;
  const mine = pages.filter(n => PAGE_NAME.exec(n)[1] === name);
  // the newest: a dated name sorts by its date; a "vN" left from before dates came is older than any dated one
  const current = mine.filter(n => !/ v\d+\.html$/i.test(n)).at(-1) || mine.at(-1);
  // the page against the one it replaces, off the page's thread where a worker can be had: the same data and viewer write nothing; else
  // what changed since that page, or that there is none to compare with
  const vN = current && / v\d+\.html$/i.test(current);
  const r = current ? await comparedOffThread(await folder.read(current), bytes, snapshot, { changes: vN }) : { same: false, changes: { first: true } };
  // the supplement first: a page is never written that opens a file not there yet
  const besides = await writeBeside(folder, bytes, snapshot, name);
  if (r.same && !vN) return { unchanged: current, written: besides.written, archived: [], stem: name };
  bytes = await withChanges(besides.bytes, r.changes);
  const out = `${name} ${savedStamp(snapshot.about?.generated || new Date().toISOString())}.html`;
  const older = mine.filter(n => n !== out);
  for (const n of older) if ((await folder.stat(`${ARCHIVE}/${n}`)).exists) throw new Error(`${ARCHIVE}/${n} exists; the earlier page was not replaced`);
  // the new page first, whole (every folder writes a temporary file and renames it): a write that fails (a Drive offline, a full disk)
  // leaves the folder as it was, its current page in place (plan §4.15j, "Keeping it updated"); a page of the same minute is replaced
  if (names.includes(out)) await folder.replaceBytes(out, bytes); else await folder.writeBytes(out, bytes);
  const archived = [];
  for (const n of older) {
    const to = `${ARCHIVE}/${n}`;
    await ensureDir(folder, ARCHIVE);
    await folder.rename(n, to);
    archived.push(to);
  }
  return { written: [out, ...besides.written], archived, stem: name };
}

// each row's cell keys (result.keys and each group's): what a row read, for Details' row sources (lib/row-sources.mjs), which the page does not
// carry. Sham's sensitivity forest held 13 MB of them, the snapshot 103 MB of outputs in all (30 Nov 2026), so they stay out.
function withoutCellKeys(model) {
  if (model?.result && 'keys' in model.result) delete model.result.keys;
  for (const g of model?.groups || []) if (g && typeof g === 'object' && 'keys' in g) delete g.keys;
  return model;
}
