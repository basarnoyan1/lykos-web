// The paper's tables and figures for Tables and figures (lib/paper-items.mjs): what the app draws from its own data, read beside the
// project folder's files, the captions of its documents and the dependency graph. Each drawing is the one its own page draws, with the
// same renderer: the PRISMA flow is Reporting's, the risk-of-bias plots are Appraisal's charts, a forest plot is Analysis's, the SWiM
// table and the evidence profile are Certainty's, the evidence table and its publication tables are the output renderer's over
// Extraction's data. An item opens that page with "Open in …", so a table or figure has one implementation and one place it is edited.
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager, lib_paging$PAGE_SIZE as PAGE_SIZE, lib_paging$SUMMARY_PAGE_SIZE as SUMMARY_PAGE_SIZE } from "../boot.mjs";
import { mountResultTables, openPatientsUsed } from './dataset-result-tables.mjs';
import { resultSources } from '../lib/result-sources.mjs';
import { searchSummary } from '../lib/search-summary.mjs';
import { lib_timings$timed as timed } from "../boot.mjs";
import { manuscriptPlaces } from '../lib/manuscript-places.mjs';
import { lib_projects$activeFolder as activeFolderOf } from "../boot.mjs";
import { store$get as get, store$update as update, store$getVersion as getVersion, store$onProjectClose as onProjectClose, store$projectGeneration as projectGeneration } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { folderResults } from '../lib/folder-results.mjs';
import { paperItems, captionsIn, familyOf, typeWord, isEarlier, isWorking } from '../lib/paper-items.mjs';
import { captionOf } from '../lib/package-import.mjs';
import { parseDocx } from '../lib/docx.mjs';
import { labels as packageLabels, plainText } from '../lib/package.mjs';
import { appSigner } from '../lib/package-state.mjs';
import { builtinOutputs, builtinLinks, currentSpec, withTableChoice } from '../lib/output-spec.mjs';
import { outputFacts, outputsMapPath } from '../lib/output-places.mjs';
import { outputStem } from '../lib/output-render.mjs';
import { evidenceModel, wordTables, isIdColumn } from '../lib/evidence-export.mjs';
import { lib_outcomes$outcomes as outcomes, lib_outcomes$timepointsOf as timepointsOf, lib_outcomes$slotId as slotId, lib_outcomes$analysisOf as analysisOf, lib_outcomes$duplicateOutcomes as duplicateOutcomes } from "../boot.mjs";
import { profileOf } from '../lib/evidence-profile.mjs';
import { swimOf } from '../lib/swim-state.mjs';
import { evidenceMapSvg, evidenceMapRows, projectMap, projectMapHead, mapOptions, mappableFields } from '../lib/evidence-map.mjs';
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { figurePanel, showFigure, showChart, download, downloadPng } from '../lib/figure.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import { trafficLight, summaryBars } from '../lib/appraisal-fig.mjs';
import { lib_figures$withFigure as withFigure, lib_figures$figureMissing as figureMissing } from "../boot.mjs";
import { schema$JUDGEMENT_TONE as JUDGEMENT_TONE } from "../boot.mjs";
import { chartSets, openCharts } from './appraisal.mjs';
import * as studyCharts from './study-charts.mjs';
import { lib_ui_components$tableRegion as tableRegion } from "../boot.mjs";
import { lib_html$emptyState as emptyState } from "../boot.mjs";
import { keysOfDrawn, placements, drawApp, useWords, datasetTitle, datasetDrawsFigure, survivalTitle, studyField } from '../lib/app-items.mjs';
import { sourceById, isStale } from '../lib/dataset-analysis-core.mjs';
import { analysisSvg } from '../lib/analysis-svg.mjs';
import { kmFigure, survivalFigureOptions } from '../lib/survival-fig.mjs';
import { survivalInputStatus } from '../lib/survival-run.mjs';
import { pooledInputStatus } from '../lib/analysis-inputs.mjs';
import { originWords, STATE_WORDS } from '../lib/results-registry.mjs';

const baseOf = p => String(p || '').slice(String(p || '').lastIndexOf('/') + 1);
const studiesWord = n => `${n} ${n === 1 ? 'study' : 'studies'}`;

/**
 * What the app draws from the project, as drawables (lib/paper-items.mjs): `{ key, concept, type, name, view, viewLabel, section, origin, node,
 * order, draw?, spec?, ... }`. `draw` names the renderer (prisma, rob, forest, summary, swim, swim-events, profile, study); `spec` is an output spec the output
 * renderer draws (the evidence table, its publication tables, the search log, the appraisal table and the built-in charts).
 */
export function drawables(s = get()) {
  const out = [], built = new Map(builtinOutputs(s).map(o => [o.id, currentSpec(o)]));
  if (builtinLinks(s).some(l => l.id === 'builtin:prisma')) out.push({ key: 'drawn:prisma', concept: 'prisma', type: 'flow', name: 'PRISMA flow diagram', view: 'reporting', viewLabel: 'Reporting', section: 'flow',
    origin: 'From Reporting: the screening counts', node: 'output:builtin:prisma', draw: 'prisma', order: 10 });
  // a primary study's participant flow is drawn by Reporting alone: its row opens that section
  const flow = builtinLinks(s).find(l => l.id === 'builtin:participant-flow');
  if (flow) out.push({ key: 'drawn:participant-flow', concept: '', type: 'flow', name: flow.title, view: 'reporting', viewLabel: 'Reporting', section: flow.section,
    origin: 'From Reporting: the recorded participant populations', node: '', link: true, order: 10 });
  let sets = [];
  try { sets = chartSets(s); } catch { sets = []; }
  for (const set of sets) {
    const fam = familyOf(`${set.tool.id} ${set.tool.name}`);
    out.push({ key: `drawn:rob:${set.tool.id}`, concept: fam ? `rob:${fam}` : '', type: 'rob-plots', name: `Risk of bias: ${set.tool.name}`, view: 'appraisal', viewLabel: 'Appraisal', tool: set.tool.id,
      origin: `From Appraisal: ${set.tool.name}, ${set.done.length} of ${studiesWord(set.n)}`, node: 'dataset:appraisal', draw: 'rob', order: 20 });
  }
  if (built.has('builtin:appraisal')) out.push({ key: 'drawn:rob-table', concept: 'rob-table', type: 'rob-table', name: built.get('builtin:appraisal').title, view: 'appraisal', viewLabel: 'Appraisal',
    origin: 'From Appraisal: every instrument', node: 'output:builtin:appraisal', spec: built.get('builtin:appraisal'), order: 25 });
  const ev = built.get('builtin:evidence'), tid = ev?.query?.template, tpl = (s.templates || []).find(t => t.id === tid);
  if (ev) {
    let model = null;
    try { model = tpl ? evidenceModel(s, tid) : null; } catch { model = null; }
    out.push({ key: 'drawn:evidence', concept: `evidence:${tid || 'default'}`, type: 'evidence', name: ev.title, view: 'extraction', viewLabel: 'Extraction', ...(tpl ? { evidence: tid } : {}),
      origin: `From Extraction${tpl ? `: ${tpl.name}` : ''}${model ? `${tpl ? ',' : ':'} ${studiesWord(model.studies.length)}` : ''}`, node: 'output:builtin:evidence', spec: ev, order: 30 });
    // its publication tables (lib/evidence-export.mjs wordTables): one per collection named "Table N", drawn by the output renderer over the same columns
    for (const cfg of model ? wordTables(model) : []) {
      const coll = (s.collections || []).find(c => c.id === cfg.collection), n = Number(/\d+/.exec(coll?.name || '')?.[0]);
      if (!coll || !n) continue;
      const select = cfg.columns.map(id => tpl.columns.find(c => c.id === id)).filter(c => c && !isIdColumn(c)).map(c => c.label);
      if (!select.some(l => /^study$/i.test(l))) select.unshift('Study label');   // a row is named by its study once
      out.push({ key: `drawn:pubtable:${n}`, concept: `pubtable:${n}`, type: 'characteristics', name: `${coll.name}${cfg.caption ? `: ${cfg.caption}` : ''}`, view: 'extraction', viewLabel: 'Extraction', evidence: tid, collection: coll.id,
        origin: `From Extraction: ${tpl.name}, ${studiesWord((coll.members || []).length)}`, node: `collection:${coll.id}`, order: 31 + n / 100,
        spec: withTableChoice(s, { id: `paper:table-${n}`, kind: 'table', title: coll.name, query: { from: 'studies', template: tid, collection: coll.name, select }, exports: ['xlsx', 'docx', 'csv'] }) });
    }
  }
  // the evidence map: once its fields are chosen (Reporting's map of a scoping review, or the fields a printed evidence map's legend names,
  // views/outputs.mjs drawPrinted), a cross-tabulation of the included studies, each arm in its own cell
  if (s.evidenceMap) {
    const map = projectMapHead(s);   // its count and fields: the crossing waits for the figure's own page
    if (map?.total) out.push({ key: 'drawn:evidence-map', concept: 'evidence-map', type: 'evidence-map', name: 'Evidence map', view: 'extraction', viewLabel: 'Extraction',
      origin: `From Extraction: ${map.rowField.label} by ${map.blocks.map(b => b.field.label).join(' and ')}`, node: 'dataset:extraction', draw: 'evidence-map', order: 35 });
  }
  if (built.has('builtin:searches')) {
    out.push({ key: 'drawn:searches', concept: 'searches', type: 'searches', name: built.get('builtin:searches').title, view: 'reporting', viewLabel: 'Reporting', section: 'search',
      origin: `From the search log: ${(s.searches || []).length} ${(s.searches || []).length === 1 ? 'search' : 'searches'}`, node: 'output:builtin:searches', spec: built.get('builtin:searches'), order: 40 });
    // the summary needs inclusion decisions as well as the log: before them it is an empty table, so it is not listed
    const summary = searchSummary(s);
    if (summary.started && summary.rows.length) out.push({ key: 'drawn:search-summary', concept: 'search-summary', type: 'search-summary', name: 'Search summary', view: 'reporting', viewLabel: 'Reporting', section: 'summary',
      origin: 'From the search log and the inclusion decisions', node: 'dataset:searches', draw: 'summary', order: 41 });
  }
  // an outcome that repeats another exactly and holds nothing (lib/outcomes.mjs duplicateOutcomes) is one row, not one per copy (owner, 2026-10-22:
  // "remove those duplicate not run ones"); Analysis offers to remove the copies
  const copies = new Set(duplicateOutcomes(s));
  for (const o of outcomes(s)) for (const t of timepointsOf(s, o.id)) {
    if (copies.has(o.id) || o.hidden) continue;   // a hidden outcome (Analysis, Hide) has no row here either
    const slot = slotId(o.id, t.id), a = analysisOf(s, slot), arms = o.derived?.kind === 'arm-contrast' ? o.derived.arms : null;
    const ran = !!a && a.estimate != null;
    // a comparison of two arms is the forest it will draw before it runs: its row says Not run, with Open in Analysis
    if (!ran && !(arms?.treated && arms?.control)) continue;
    const name = [o.name || 'Pooled effect', t.label].filter(Boolean).join(', ');
    const sides = a?.contrast ? [a.contrast.treated, a.contrast.control] : arms ? [arms.treated, arms.control] : null;
    // a comparison of two arms names its sides, so the caption that names them places it (lib/paper-items.mjs)
    // a result kept by Make or Syntheses says so (`made`); its versions are the analysis's (lib/result-versions.mjs)
    let status = '';
    try { status = ran ? pooledInputStatus(s, a, slot) : ''; } catch { status = ''; }
    out.push({ key: `drawn:forest:${slot}`, concept: `forest:${slot}`, type: 'forest', name: `Forest plot: ${name}`, view: 'analysis', viewLabel: 'Analysis', outcome: o.id, slot, outcomeName: name,
      ...(sides ? { sides } : {}), ...(ran ? { result: `analysis:${slot}`, at: a.at || '', state: STATE_WORDS[status] || '' } : { notRun: true }),
      origin: ran ? originWords(a.made || 'Analysis', `${name}${a.k ? `, ${studiesWord(a.k)}` : ''}`) : `From Analysis: ${name}, not run`, node: `analysis:${slot}`, draw: 'forest', order: 50 });
  }
  // a figure of Syntheses the package holds: drawn from the project each time, as Syntheses draws it
  const synthItems = new Map();
  for (const it of Object.values(s.package?.items || {})) {
    const key = it.source?.app;
    if (!key?.startsWith?.('synth:')) continue;
    if (!synthItems.has(key)) synthItems.set(key, { title: it.title, prints: [] });
    if (typeof it.source.was === 'string') synthItems.get(key).prints.push(it.source.was);
  }
  for (const [key, { title, prints }] of synthItems) {
    const kind = key.split(':')[1].split('/')[0];
    out.push({ key: `drawn:${key}`, concept: '', type: kind === 'swim' || kind === 'effects' ? 'swim' : 'forest', name: title || 'Synthesis figure', view: 'syntheses', viewLabel: 'Syntheses',
      origin: originWords('Syntheses'), node: '', draw: 'synth', app: key, order: 55, ...(prints.length ? { prints } : {}) });
  }
  let profile = null, swim = null;
  try { profile = profileOf(s); swim = swimOf(s); } catch { /* a project with no certainty work draws neither */ }
  if (profile?.rows?.length) {
    const rated = `${profile.rows.length} ${profile.rows.length === 1 ? 'outcome' : 'outcomes'}`;
    out.push({ key: 'drawn:sof', concept: 'sof', type: 'sof', name: 'Summary of findings', view: 'certainty', viewLabel: 'Certainty', origin: `From Certainty: ${rated}`, node: '', draw: 'sof', order: 59 },
      { key: 'drawn:profile', concept: 'profile', type: 'profile', name: 'GRADE evidence profile', view: 'certainty', viewLabel: 'Certainty', section: 'evidence-profile',
        origin: `From Certainty: ${rated}`, node: '', draw: 'profile', order: 60 });
  }
  // a printed comparison drawn from its own counts (views/outputs.mjs drawPrinted): placed at the figure it was run for
  for (const [label, run] of Object.entries(s.figureRuns || {})) {
    if (!run?.labels?.length) continue;
    out.push({ key: `drawn:figure-run:${label}`, concept: '', printedAs: label, type: 'forest', name: `Forest plot: ${run.outcomeName || `${run.contrast?.treated} vs ${run.contrast?.control}`}`,
      view: 'outputs', viewLabel: 'Tables and figures', origin: `From ${String(run.source).slice(String(run.source).lastIndexOf('/') + 1)}: ${studiesWord(run.labels.length)}`,
      node: '', draw: 'forest', run, order: 59 });
  }
  // a printed synthesis without meta-analysis of a collection's studies (views/outputs.mjs drawPrinted chose the collection its caption names):
  // each arm's events by outcome, read from the evidence table (lib/swim-events.mjs), placed at the figure it was made for
  for (const [label, choice] of Object.entries(s.swimTables || {})) {
    const coll = (s.collections || []).find(c => c.id === choice?.collection), t = (s.templates || []).find(x => x.id === choice?.template);
    if (!coll || !t) continue;
    out.push({ key: `drawn:swim-events:${label}`, concept: '', printedAs: label, type: 'swim', name: 'Synthesis without meta-analysis', view: 'extraction', viewLabel: 'Extraction',
      origin: choice.data ? `From ${choice.data.slice(choice.data.lastIndexOf('/') + 1)}: ${coll.name}, ${studiesWord((coll.members || []).length)}`
        : `From Extraction: ${t.name}, ${coll.name}, ${studiesWord((coll.members || []).length)}`, node: `collection:${coll.id}`, draw: 'swim-events', swim: choice, order: 62 });
  }
  if (swim?.outcomes?.length) out.push({ key: 'drawn:swim', concept: 'swim', type: 'swim', name: 'Synthesis without meta-analysis', view: 'certainty', viewLabel: 'Certainty', section: 'swim',
    origin: `From Certainty: ${swim.outcomes.length} outcome ${swim.outcomes.length === 1 ? 'domain' : 'domains'}`, node: '', draw: 'swim', order: 61 });
  // the built-in charts and tables of this page: drawn and edited here (a duplicate is a saved output)
  for (const id of ['builtin:year', 'builtin:collections', 'builtin:cases', 'builtin:strategy']) if (built.has(id)) {
    const spec = built.get(id);
    out.push({ key: `drawn:${id.slice(8)}`, concept: '', type: spec.kind === 'chart' ? 'chart' : id === 'builtin:cases' ? 'cases' : 'table', name: spec.title, view: 'outputs', viewLabel: 'Tables and figures',
      origin: 'Built in', node: `output:${id}`, spec, order: 70 });
  }
  // the chart of the included studies by a characteristic: placed by the characteristic it shows (lib/app-items.mjs study:<field>)
  if (studyCharts.hasFieldChart(s)) out.push({ key: 'drawn:study-field', concept: '', type: 'chart', name: 'Studies by characteristic', view: 'outputs', viewLabel: 'Tables and figures',
    origin: 'From the included studies', node: '', draw: 'study', field: studyField(s, studyCharts.shownField())?.id || '', order: 71 });
  // the results kept from the project's own rows: each dataset analysis (Datasets; a Kaplan–Meier kept from Make on the Data summary) and the
  // patient data's time-to-event analysis (Analysis). Each is a row of Saved until the paper places it; its versions are the result's.
  for (const a of s.datasetAnalyses || []) {
    if (!a?.result) continue;
    const d = sourceById(a.datasetId, s), fig = datasetDrawsFigure(a), rows = a.result.n?.used;
    let stale = false;
    try { stale = isStale(a, s); } catch { stale = true; }
    out.push({ key: `drawn:dataset:${a.id}`, concept: '', type: a.kind === 'km' ? 'km' : fig ? 'chart' : 'table', name: datasetTitle(a), view: 'datasets', viewLabel: 'Datasets',
      origin: originWords(a.made || 'Datasets', [d?.name || a.frozenData?.name, rows != null ? `${rows} rows` : ''].filter(Boolean).join(', ')), node: `analysis:ds:${a.id}`,
      draw: 'dataset', id: a.id, kept: true, result: `dataset:${a.id}`, at: a.at || '', state: stale ? STATE_WORDS.stale : a.frozenData ? STATE_WORDS.current : '', order: 80 });
  }
  const sv = s.survival;
  if (sv && (sv.ext?.km || sv.plot)) {
    let status = '';
    try { status = survivalInputStatus(s); } catch { status = ''; }
    const c = sv.ext?.counts;
    out.push({ key: 'drawn:survival', concept: '', type: 'km', name: survivalTitle(sv), view: 'analysis', viewLabel: 'Analysis',
      origin: originWords('Analysis', ['patient data', c ? `${c.n} patients, ${c.events} events` : ''].filter(Boolean).join(', ')), node: '', draw: 'survival', kept: true, result: 'survival',
      at: sv.at || '', state: STATE_WORDS[status] || '', order: 81 });
  }
  return out;
}

// ---- the folder: its result files, the captions of its documents, the dependency graph ----------------------------------------------
const DOC_MAX = 8 * 1024 * 1024, DOCS_MAX = 8;
const captionCache = new Map();   // `${path}|${size}|${mtime}` → captions; a document is parsed once a session while it is unchanged
let loaded = null;                // { folder, generation, at, rows, captions, graph, facts }
const FRESH_MS = 30_000;

// a short, draft or copied version of a document numbers its items its own way: read after the documents of record
const variant = name => (/(^|[_\s-])(short|draft|copy|temp|old|test)([_\s.-]|$)/i.test(name) ? 1 : 0);
/** The documents whose captions place items: Word files named for figures, tables, a supplement or a manuscript, the newest first, not working or earlier copies. */
function captionDocs(rows, isEarlier, isWorking) {
  const seen = new Set(), out = [];
  const docs = rows.filter(r => r.paths.docx && !isEarlier(r.paths.docx) && !isWorking(r.paths.docx, r.name) && /figure|table|supplement|legend|manuscript|paper|main/i.test(r.name))
    .sort((a, b) => variant(a.name) - variant(b.name) || (b.mtime || 0) - (a.mtime || 0));
  for (const r of docs) {
    const key = `${r.name}|${r.size}`;
    if (seen.has(key) || (r.size || 0) > DOC_MAX) continue;
    seen.add(key); out.push(r);
    if (out.length >= DOCS_MAX) break;
  }
  return out;
}
async function readCaptions(folder, row) {
  const path = row.paths.docx, key = `${path}|${row.size}|${row.mtime}`;
  if (captionCache.has(key)) return captionCache.get(key);
  let found = [];
  try {
    const parsed = await parseDocx(await folder.read(path));
    const clean = t => String(t || '').replace(/\{\{[^}]*\}\}/g, '');
    found = captionsIn(parsed.blocks.filter(b => b.type !== 'table' && b.type !== 'figure').map(b => {
      const runs = b.runs || [], n = runs.findIndex(r => !r.b);
      return { text: clean(b.text), lead: clean((n < 0 ? runs : runs.slice(0, n)).map(r => r.t || '').join('')) };
    }), path, captionOf);
  } catch { found = []; }
  captionCache.set(key, found);
  return found;
}
/** The package's items as captions: an item's label is its place in the paper, its source file a printed version (plan, package amendment). */
function packageCaptions(s) {
  const pkg = s.package;
  if (!pkg?.items) return [];
  const L = packageLabels(pkg), out = [];
  for (const part of pkg.parts || []) for (const id of part.items || []) {
    const it = pkg.items[id], label = L.get(id);
    const m = /^(Table|Figure)\s+(S?)(\d+)$/.exec(label || '');
    if (!it || !m) continue;
    out.push({ label, kind: m[1] === 'Table' ? 'table' : 'figure', supp: !!m[2], n: Number(m[3]), title: plainText(it.title, x => L.get(x)).trim() || label, text: plainText(it.legend || '', x => L.get(x)),
      doc: part.file || '', paths: it.source?.path ? [it.source.path] : [] });
  }
  return out;
}

/** What the dependency graph says of a file, for the items (lib/paper-items.mjs `graph`). */
export function graphFacts(g) {
  if (!g) return {};
  const nodeOf = p => g.nodes.get(`file:${p}`);
  const into = id => g.into.get(id) || [], outOf = id => g.out.get(id) || [];
  return {
    templateOf(p) {
      const n = nodeOf(p); if (!n) return null;
      for (const e of outOf(n.id)) if (e.kind === 'adopted-into') { const c = g.nodes.get(e.to); if (c?.table) return c.table; }
      return null;
    },
    madeFrom(p) {
      const n = nodeOf(p); if (!n) return [];
      const out = [];
      for (const e of into(n.id)) {
        const from = g.nodes.get(e.from);
        if (e.kind === 'writes') { const inputs = into(from.id).filter(x => x.kind === 'read-by').map(x => baseOf(g.nodes.get(x.from).label)); out.push(`Made by ${baseOf(from.label)}${inputs.length ? ` from ${inputs.slice(0, 3).join(', ')}${inputs.length > 3 ? ` and ${inputs.length - 3} more` : ''}` : ''}`); }
        else if (from?.kind === 'file') out.push(`Built from ${baseOf(from.label)}`);
      }
      return out;
    },
    usedBy(p) {
      const n = nodeOf(p); if (!n) return [];
      const out = [], tables = new Set();
      for (const e of outOf(n.id)) {
        const to = g.nodes.get(e.to);
        if (e.kind === 'adopted-into' && to?.table) { const t = g.nodes.get(`template:${to.table}`); tables.add(t?.label || to.table); }
        else if (to?.kind === 'script') out.push(`Read by ${baseOf(to.label)}`);
        else if (to?.kind === 'output') out.push(`In the package as ${to.label}`);
        else if (to?.kind === 'file') out.push(`Used for ${baseOf(to.label)}`);
      }
      return [...[...tables].map(t => `Supplied the cells of ${t}`), ...out];
    },
  };
}

/**
 * The folder read for the page: its result rows and captions first (`onRows`), then the dependency graph (`onGraph`), each once per folder
 * and project state for half a minute. Returns the last result at once when it is fresh, so a redraw shows what it showed.
 */
export function folderPaper(folder, { onUpdate = () => {}, graph = true } = {}) {
  const gen = projectGeneration(), fresh = loaded && loaded.folder === folder && Date.now() - loaded.at < FRESH_MS;
  if (fresh && loaded.generation === gen) { if (graph && loaded.graphLater) { const later = loaded.graphLater; loaded.graphLater = null; later(onUpdate); } return loaded; }
  if (!folder) { loaded = null; return null; }
  const had = loaded && loaded.folder === folder ? loaded : null;
  const cur = { folder, generation: gen, at: Date.now(), rows: had?.rows || null, captions: had?.captions || [], graph: had?.graph || null, facts: had?.facts || null, sig: had?.sig || '', state: had?.state || null,
    matches: had?.matches || null, matchSig: had?.matchSig || '', map: had?.map || null };
  loaded = cur;
  (async () => {
    let rows = [];
    try { rows = (await timed('outputs: folder read', () => folderResults(folder))).flatMap(g => g.items); } catch { rows = []; }
    const caps = [];
    for (const r of captionDocs(rows, isEarlier, isWorking)) caps.push(...await readCaptions(folder, r));
    if (loaded !== cur) return;
    // the build's map of outputs (id -> place in the manuscript), which places a saved output at the printed item it is
    let map = null, mapStamp = '';
    try { const at = outputsMapPath(get()), st = at && await folder.stat(at); if (st?.exists) { map = JSON.parse(new TextDecoder().decode(await folder.read(at))); mapStamp = `${st.mtime}:${st.size}`; } } catch { map = null; }
    if (loaded !== cur) return;
    // a folder read again that gives what it gave is not news: the page is not drawn again under the person
    const sig = `${rows.map(r => `${r.open}:${r.mtime}:${r.size}`).join('|')}#${caps.map(c => `${c.label}:${c.title}:${c.doc}`).join('|')}#${mapStamp}`;
    const same = had?.sig === sig;
    cur.sig = sig;
    // `graph: false` (the page loaded ahead, not shown): the scripts and the graph wait for the call that shows it, which may be the
    // redraw onUpdate makes below (the rows arrived after the page was drawn), so the wait is set first
    if (!graph) cur.graphLater = tell => { if (loaded === cur) withGraph(cur, had, same, tell); };
    if (!same) { cur.rows = rows; cur.captions = caps; cur.map = map; onUpdate(cur); }
    if (!graph) return;
    await withGraph(cur, had, same, onUpdate);
  })();
  return cur;
}
async function withGraph(cur, had, same, onUpdate) {
  const folder = cur.folder;
  {
    // the package's prints whose panels are the app's results (lib/package-follow.mjs printedMatches, kept by each file's stamps), read beside
    // the graph: such a print's row is drawn by the app, never "File only"
    const matching = import('../lib/package-follow.mjs').then(m => m.printedMatches(folder, get(), { version: getVersion() })).catch(() => null);
    try {
      const [depsFiles, depsGraph] = await Promise.all([import('../lib/deps-files.mjs'), import('../lib/deps-graph.mjs')]);
      const keep = had?.facts && had.at > Date.now() - FRESH_MS * 10;   // the scripts are read again after five minutes
      cur.facts = keep ? had.facts : await timed('outputs: scripts read', () => depsFiles.collectFileFacts(folder));
      cur.state = get();
      // built a section a task (lib/deps-graph.mjs buildGraphAsync): 368 ms in one task on the sham review (3 Nov 2026) held a press on the rail
      cur.graph = await graphOf(cur.state, cur.facts, () => depsGraph.buildGraphAsync(cur.state, cur.facts, afterFrame));
      if (loaded !== cur) return;
    } catch { cur.graph = null; }
    const matches = await matching, matchSig = matches ? JSON.stringify([...matches]) : cur.matchSig;
    const moved = !!matches && matchSig !== cur.matchSig;
    // new matches are new items: the captions are given anew, so the page's items are made again (views/outputs.mjs paperNow keeps them by these)
    if (moved) { cur.matches = matches; cur.matchSig = matchSig; cur.captions = cur.captions.slice(); }
    if (loaded === cur && (!same || moved || cur.graph !== had?.graph)) onUpdate(cur);
  }
}
// The dependency graph of a project version and the scripts' facts as read: built once for them (216-247 ms a visit in the desktop app at
// 30,210 records, 1 Nov 2026, built again on every visit after half a minute), again only after a change of the project or a read of the scripts.
let graphMemo = null;
const afterFrame = () => new Promise(r => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(r, 0)) : setTimeout(r, 0)));
async function graphOf(state, facts, build) {
  const v = getVersion(), generation = projectGeneration();
  if (graphMemo && graphMemo.state === state && graphMemo.v === v && graphMemo.facts === facts) return graphMemo.graph;
  const graph = await build();
  if (generation === projectGeneration() && v === getVersion()) graphMemo = { state, v, facts, graph };
  return graph;
}
/** Forgets what was read, so the next visit reads the folder again. */
export const forgetFolder = () => { loaded = null; graphMemo = null; };
onProjectClose(forgetFolder);

/**
 * The tables and figures the app draws that the package or the manuscript holds (lib/app-items.mjs placements), as captions that name their
 * drawing (`drawn`), so the drawing is listed at that place (Figure S2, Table 1) and its connections say where it is used.
 */
function placedCaptions(s, list) {
  const out = [];
  for (const [key, places] of placements(s)) {
    const d = list.find(x => keysOfDrawn(x).some(k => k.key === key));
    if (!d) continue;
    for (const p of places) {
      const m = /^(Table|Figure)\s+(S?)(\d+)$/.exec(p.label || '');
      if (!m) continue;
      out.push({ label: p.label, kind: m[1] === 'Table' ? 'table' : 'figure', supp: !!m[2], n: Number(m[3]), title: p.title || d.name, text: '', doc: '', drawn: d.key, where: p.where, ...(p.itemId ? { pkgItem: p.itemId } : {}) });
    }
  }
  return out;
}
/** The items of the page from the drawables and what the folder gave (lib/paper-items.mjs). */
// The manuscript's tables, figures and supplementary items as Tables and figures lists them (lib/manuscript-places.mjs), worked out once a
// version and folder read: Submission › Files, its Overview and the journal limits count from this one list.
let placedMemo = { s: null, version: -1, got: null, rows: null, captions: null, value: null };
export function manuscriptPlacesNow(s, onUpdate = () => {}) {
  const got = folderPaper(activeFolderOf(), { onUpdate, graph: false });
  const m = placedMemo;
  if (m.s === s && m.version === getVersion() && m.got === got && m.rows === got?.rows && m.captions === got?.captions) return m.value;
  const value = manuscriptPlaces(s, { ...itemsOf(s, got), map: got?.map || null });
  placedMemo = { s, version: getVersion(), got, rows: got?.rows, captions: got?.captions, value };
  return value;
}
export function itemsOf(s, got) {
  const list = drawables(s), placed = placedCaptions(s, list);
  const inPackage = placed.filter(c => c.where === 'package'), labelled = new Set(inPackage.map(c => c.label));
  // each saved output with the place the build gave it: it draws the printed item it is (lib/output-places.mjs)
  const outputs = (s.outputs || []).flatMap(o => { const sp = currentSpec(o); return sp ? [{ ...outputFacts(o, sp, got?.map?.[o.id]?.place), stem: outputStem(sp), spec: sp }] : []; });
  const items = paperItems({ drawables: list, rows: got?.rows || [], graph: graphFacts(got?.graph), matches: got?.matches || null, outputs,
    captions: [...inPackage, ...packageCaptions(s).filter(c => !labelled.has(c.label)), ...placed.filter(c => c.where === 'manuscript'), ...(got?.captions || [])] });
  // where the paper uses each item (`uses`, on its row and in its details): a drawing by the package parts and manuscript blocks that hold its
  // key, any item by the package part that holds its label ("In Spine figures as Figure 3", "In the manuscript, Results ¶4")
  const at = placements(s), L = s.package?.items ? packageLabels(s.package) : new Map(), byLabel = new Map();
  for (const part of s.package?.parts || []) for (const id of part.items || []) { const label = L.get(id); if (label) (byLabel.get(label) || byLabel.set(label, []).get(label)).push(`In ${part.name} as ${label}`); }
  // whether a drawing the package built still reads the data it was built from: Current, or Changed since made (the row's state column)
  const sig = s.package?.parts?.length ? appSigner(s) : null;
  for (const it of items.items) {
    if (sig && it.drawn) for (const k of keysOfDrawn(it.drawn)) for (const part of s.package.parts) {
      const kept = (s.package.builds?.[part.id] || []).at(-1)?.sources?.[`app:${k.key}`];
      if (kept) it.built = kept === sig(k.key) && it.built !== 'Changed since made' ? 'Current' : 'Changed since made';
    }
    const uses = new Set();
    if (it.drawn) for (const k of keysOfDrawn(it.drawn)) for (const p of at.get(k.key) || []) uses.add(useWords(p));
    if (it.label) for (const w of byLabel.get(it.label) || []) uses.add(w);
    it.uses = [...uses];
    for (const w of it.uses) if (!it.usedBy.includes(w)) it.usedBy.push(w);
  }
  return items;
}

/** What the graph says of a drawing: what it is read from and where it ends up, in words. */
export async function nodeFacts(g, id) {
  if (!g || !id || !g.nodes.has(id)) return { madeFrom: [], usedBy: [] };
  const dg = await import('../lib/deps-graph.mjs');
  const o = dg.origins(g, id), d = dg.deliverables(g, id, { steps: false });
  const named = o.items.filter(n => ['template', 'dataset', 'file', 'script', 'analysis', 'collection'].includes(n.kind)).slice(0, 4).map(n => (n.kind === 'file' || n.kind === 'script' ? baseOf(n.label) : n.label));
  const rest = dg.restText(o.rest);
  return { madeFrom: [named.length ? `Reads ${named.join(', ')}` : '', rest ? `Built from ${rest}` : ''].filter(Boolean), usedBy: d.total ? [`Used in ${dg.endsText(d.counts)}`] : [] };
}

// ---- drawing an item --------------------------------------------------------------------------------------------------------------
const screen = () => figureTokens(null, { medium: 'screen' }), print = () => figureTokens(null, { medium: 'export' });

/** Draws a drawable that is not an output spec into `host`, with the renderer its own page uses. */
/**
 * A drawn item with nothing to show yet: what fills it, and a button to the page that does (its source view). Tables and figures' item
 * page names the item in its title bar, so this says what is missing, not the item again.
 */
function emptyItem(host, d, ctx, title, detail) {
  host.innerHTML = emptyState({ icon: 'clock', title, detail, help: true, actions: [{ id: 'item-go', label: `Open ${d.viewLabel}`, primary: true }] });
  host.querySelector('#item-go')?.addEventListener('click', () => openSource(d, ctx));
}
/** Why a drawn item has nothing to show, or '' (its title bar's Download is off while there is nothing). */
export function drawnEmpty(d, s = get()) {
  if (d?.draw === 'summary') return !!searchSummary(s).rows.length && searchSummary(s).started ? '' : 'empty';
  if (d?.draw === 'sof') return drawApp(s, 'sof').error ? 'empty' : '';
  return '';
}
/** The downloads of a drawn item that has no output spec, for its title bar's Download: null when it has none of its own. */
export async function drawnMenu(d, note = () => {}) {
  if (d?.draw === 'summary') return (await import('./search-summary-panel.mjs')).summaryMenu(note);
  if (d?.draw === 'sof') {
    const { downloadCsv } = await import('../lib/figure.mjs');
    return [{ label: 'CSV', icon: 'download', run: () => { const sof = drawApp(get(), 'sof'); if (!sof.error) downloadCsv(sof.rows, 'summary-of-findings.csv'); } }];
  }
  if (d?.draw === 'prisma') {
    // the print drawing, the one Print shows, and its counts
    const [rp, sub, { downloadItems }] = await Promise.all([import('./reporting.mjs'), import('../lib/submission.mjs'), import('../lib/figure.mjs')]);
    return downloadItems({ name: rp.flowFileName(), svg: () => sanitizeSvg(rp.previewSvg(false, 'export', false)),
      data: () => [['Count', 'Value', 'Source'], ...sub.prismaCountRows(get()).map(r => [r.label, r.count, r.source])] });
  }
  return null;
}
export const hasItemMenu = d => ['summary', 'sof', 'prisma'].includes(d?.draw);

/** A Syntheses figure from its package key (synth:<kind>:<outcome>:<code>): the app's own drawing on screen, the print drawing otherwise. */
export async function synthFigure(s, key, onScreen) {
  const [sp, sf] = await Promise.all([import('../lib/synth-project.mjs'), import('../lib/synth-figures.mjs')]);
  const [, kind, oid, ...rest] = key.split(':'), code = rest.join(':'), m = sp.synthesisModel(s);
  return onScreen ? sf.screenFigureOf(m, kind, oid, code, { width: 560 }) : sf.figureOf(m, kind, oid, code);
}

let flowLook = 'app';   // the PRISMA flow's look on its page: 'app' or 'print'
export const flowLookOf = () => flowLook;
export function setFlowLook(v) { flowLook = v === 'print' ? 'print' : 'app'; }

export async function drawInto(host, d, ctx, { caption = '' } = {}) {
  const s = get();
  if (d.draw === 'prisma') {
    // two looks of one figure (plan v1 step 6; the owner, 5 Dec 2026: "i hope we can draw it in our style and the print style"): App, the
    // screen drawing in the app's type and colors whose boxes open their records in the right pane; Print, the journal figure on its page,
    // the same drawing Download saves
    const [rp, panel, { fitFigure }] = await Promise.all([import('./reporting.mjs'), import('./prisma-records-panel.mjs'), import('../lib/split-fit.mjs')]);
    if (!host.isConnected) return;
    host._flowRelease?.(); host._flowRelease = null;
    if (flowLook === 'print') {
      host.innerHTML = `<div class="flow-sheet"><figure class="flow-page">${sanitizeSvg(rp.previewSvg(false, 'export', false))}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure></div>`;
      return;
    }
    panel.boxesRead(rp.flowRead);
    host.innerHTML = '<div class="flow-app" data-prisma-preview></div>';
    host._flowRelease = fitFigure(host.firstChild, w => sanitizeSvg(rp.flowAt(Math.min(w, 960))), { then: box => panel.wireBoxes(box, ctx) });
    return;
  }
  if (d.draw === 'rob') {
    const set = chartSets(s).find(x => x.tool.id === d.tool);
    if (!set) { emptyItem(host, d, ctx, 'No complete assessment yet', ''); return; }
    const { tool, done } = set, source = [`${done.length} of ${studiesWord(set.n)} appraised`];
    const judgements = () => [['Study', ...[...tool.domains, ...(tool.overall ? [{ id: 'overall', label: 'Overall' }] : [])].map(x => x.label)],
      ...done.map(r => [r.label, ...[...tool.domains.map(x => x.id), ...(tool.overall ? ['overall'] : [])].map(id => r.values[id] || '')])];
    // on screen the figure the item page draws (lib/rob-screen.mjs: the summary bars and the traffic light as one, at the panel's width, never
    // past its size): a segment lists its studies, a judgement opens the study in Appraisal at its domain, a study's name the study; Download is the print, the traffic light
    // and the summary each as robvis draws them
    const { robScreen } = await import('../lib/rob-screen.mjs');
    if (!host.isConnected) return;
    host.innerHTML = figurePanel({ title: 'Risk of bias', id: 'tf-rob', zoom: false });
    const marked = w => robScreen(tool, done, { style: screen(), width: w, tones: JUDGEMENT_TONE, part: done.length > 1 ? 'both' : 'grid' }).replace(/ data-study="([^"]*)"/g, ' data-study="$1" data-idt-study="$1"');
    const summarySvg = () => sanitizeSvg(summaryBars(tool, done, JUDGEMENT_TONE, { style: print(), source }));
    showChart(host, 'tf-rob', marked, 'risk-of-bias-traffic-light', { exportSvg: () => trafficLight(tool, done, JUDGEMENT_TONE, { style: print(), source }), data: judgements,
      more: [{ label: 'Summary plot (SVG)', icon: 'download', run: () => download(summarySvg(), 'risk-of-bias-summary.svg', 'image/svg+xml') }, { label: 'Summary plot (PNG)', icon: 'download', run: () => downloadPng(summarySvg(), 'risk-of-bias-summary.png') }] });
    const chart = host.querySelector('#tf-rob');
    chart.onclick = chart.onkeydown = null;   // the drill below answers the marks: a judgement opens it in Appraisal, a segment lists its studies
    const { wireDrill } = await import('../lib/figure-drill.mjs');
    const openStudy = (id, at) => (ctx?.openStudyResults ? ctx.openStudyResults('appraisal', id, at?.domain ? { domain: at.domain } : undefined) : document.dispatchEvent(new CustomEvent('lykos:open-study', { detail: { id } })));
    wireDrill(chart, { id: 'tf-rob-drill', open: openStudy, library: id => document.dispatchEvent(new CustomEvent('lykos:show-in-library', { detail: { id } })) });
    return;
  }
  if (d.draw === 'printed') {
    // a print whose panels are the app's results (lib/paper-items.mjs printedDrawable): each panel drawn from its result as Submission › Files
    // draws the package item (views/item-detail.mjs), As it prints one press away
    const { activeFolder } = await import('../lib/projects.mjs'), folder = activeFolder(), it = s.package?.items?.[d.pkg];
    const [pd, view] = await Promise.all([import('../lib/printed-data.mjs'), import('./item-detail.mjs')]);
    const printed = it && folder ? await pd.printedFacts(s, it, folder).catch(() => null) : null;
    if (!host.isConnected) return;
    if (!printed?.panels?.length) { emptyItem(host, d, ctx, 'Not drawn now', 'Its print no longer reads as panels the app holds.'); return; }
    host.innerHTML = `<div class="idt ui-flush" data-idt="${esc(d.pkg)}"><div class="idt-preview" data-idt-preview="${esc(d.pkg)}"></div></div>`;
    view.wirePane(host, ctx, { printed: new Map([[d.pkg, printed]]), folder });
    return;
  }
  if (d.draw === 'synth') {
    const f = await synthFigure(s, d.app, true);
    if (f.error) { emptyItem(host, d, ctx, 'Not drawn now', f.error); return; }
    host.innerHTML = figurePanel({ title: f.title, id: 'tf-synth' });
    showFigure(host, 'tf-synth', f.svg, 'synthesis-figure', { exportSvg: async () => (await synthFigure(get(), d.app, false)).svg });
    return;
  }
  if (d.draw === 'forest') {
    const a = d.run || analysisOf(s, d.slot), fp = await import('../lib/forest-page.mjs');
    // a comparison not run yet: the title bar's Open in Analysis runs it
    if (!a || a.estimate == null) { emptyItem(host, d, ctx, 'Not run yet', 'The forest plot draws once this outcome\'s analysis has run.'); return; }
    host.innerHTML = figurePanel({ title: 'Forest plot', id: 'tf-forest' });
    const opts = { labels: a.labels };
    if (!fp.mountForest(host, 'tf-forest', a, opts) && !withFigure(a, 'svg', svg => showFigure(host, 'tf-forest', svg, 'forest-plot', opts), () => figureMissing(host, 'tf-forest'))) figureMissing(host, 'tf-forest');
    return;
  }
  if (d.draw === 'summary') {
    const sp = await import('./search-summary-panel.mjs');
    if (sp.summaryEmpty(s)) { emptyItem(host, d, ctx, sp.summaryEmpty(s), ''); return; }
    host.innerHTML = sp.summaryBody(s);   // headed and downloaded from the title bar (views/outputs.mjs)
    sp.wireSummaryRuns(host);
    return;
  }
  if (d.draw === 'sof') {
    const sof = drawApp(s, 'sof');
    if (sof.error) { emptyItem(host, d, ctx, sof.error, 'Rate an outcome in Certainty.'); return; }
    const [header, ...rows] = sof.rows;
    host.innerHTML = `<div class="panel"><div data-sof-table></div>${sof.notes.length ? `<div class="panel-body" data-result-notes>${notesHtml(sof.notes, 'tf-sof-notes', true)}</div>` : ''}</div>`;
    mountResultTables(host.querySelector('[data-sof-table]'), { title: 'Summary of findings', tables: [{ header, rows }] },
      { id: 'tf-sof', publication: true, rowPlaceholder: '—' });
    if (sof.notes.length) wireNotes(host.querySelector('[data-result-notes]'), sof.notes, 'tf-sof-notes', true);
    return;
  }
  if (d.draw === 'evidence-map') {
    const map = projectMap(s), shade = s.evidenceMap?.shade || '', patients = s.evidenceMap?.patients || '';
    host.innerHTML = `${map ? mapTools(s, map) : ''}${figurePanel({ title: 'Evidence map', id: 'tf-map' })}`;
    showFigure(host, 'tf-map', evidenceMapSvg(map, { style: screen(), shade, patients }), 'evidence-map', { exportSvg: () => evidenceMapSvg(projectMap(get()), { style: print(), shade, patients }),
      data: () => evidenceMapRows(projectMap(get())) });
    if (map) wireMapTools(host, map, () => drawInto(host, d, ctx));
    return;
  }
  if (d.draw === 'swim-events') {
    const rows = await swimRowsFor(s, d.swim, (await import('../lib/projects.mjs')).activeFolder());
    mountSwimEvents(host, rows);
    return;
  }
  if (d.draw === 'swim') { (await import('./certainty-extra.mjs')).renderSwim(host, ctx, true); return; }
  if (d.draw === 'profile') { (await import('./certainty-extra.mjs')).renderProfile(host, ctx); return; }
  if (d.draw === 'study') studyCharts.render(host, ctx, 'field');
  if (d.draw === 'dataset') {
    const a = (s.datasetAnalyses || []).find(x => x.id === d.id), r = a?.result;
    if (!r) { emptyItem(host, d, ctx, 'Not kept now', 'The analysis was removed from its dataset.'); return; }
    const fig = datasetDrawsFigure(a);
    host.innerHTML = `${fig ? figurePanel({ title: datasetTitle(a), id: 'tf-dataset' }) : ''}${resultTablesHtml(r)}`;
    const sources = a.datasetId === 'patients' && a.frozenData ? resultSources({ data: a.frozenData, kind: a.kind, inputs: a.inputs, result: r, population: a.population, stale: (() => { try { return isStale(a, s); } catch { return true; } })() }) : null;
    mountResultTables(host.querySelector('#tf-result-tables'), r, { id: `tf-result-${s.project?.id || ''}-${d.id}`, publication: true, sources,
      onSources: sources && ctx?.go ? (ids, label) => openPatientsUsed(ctx.go, ids, label) : null, say: ctx?.say });
    if (fig) showFigure(host, 'tf-dataset', analysisSvg(r.plot, { style: screen() }), 'analysis', { exportSvg: () => drawApp(get(), `dataset:${d.id}`).svg || '' });
    return;
  }
  if (d.draw === 'survival') {
    const sv = s.survival, e = sv?.ext;
    if (!sv) { emptyItem(host, d, ctx, 'Not kept now', 'Run the time-to-event analysis in Analysis.'); return; }
    host.innerHTML = figurePanel({ title: 'Kaplan–Meier', id: 'tf-km' });
    const svg = e?.km ? kmFigure(e.km, { xLabel: 'Months', ci: false, ...survivalFigureOptions(e.tests, e.spec), style: screen() }) : sv.plot;
    showFigure(host, 'tf-km', svg, 'kaplan-meier', { exportSvg: () => drawApp(get(), 'survival').svg || '' });
  }
}

// ---- the evidence map's own choices (s.evidenceMap): a second crossing field, rows grouped, levels merged ----------------------------------
/** The map's tools: columns also by a second field, rows grouped by a field (its value or first word), and Merge for levels. */
function mapTools(s, map) {
  const e = s.evidenceMap || {}, opts = mapOptions(s), used = new Set([...map.rowField.id.split('+'), map.colField.id]);
  const fields = mappableFields(s).filter(f => !used.has(f.id));
  const group = opts.group?.field || '';
  return uiBar({ kind: 'tools', id: 'tf-map-tools', label: 'Evidence map', filters: [
    { type: 'select', id: 'tf-map-col2', label: 'Second columns', value: opts.col2 || '', options: [['', `Columns by ${map.colField.label} only`], ...fields.map(f => [f.id, `Columns also by ${f.label}`])] },
    { type: 'select', id: 'tf-map-group', label: 'Group rows', value: group, options: [['', 'Rows not grouped'], ...mappableFields(s).filter(f => f.id !== map.colField.id && f.id !== opts.col2).map(f => [f.id, `Rows grouped by ${f.label}`])] },
    ...(group ? [{ type: 'select', id: 'tf-map-how', label: 'Group by', value: e.group?.how === 'first-word' ? 'first-word' : 'value', options: [['value', 'Its whole value'], ['first-word', 'Its first word']] }] : [])],
    actions: [{ id: 'tf-map-merge', label: 'Merge levels', icon: 'merge', role: 'secondary', menu: true }],
    overflow: [{ id: 'tf-map-nr', label: opts.mergeUnknown ? 'Keep a part not reported as its own row' : 'Merge a part not reported into its family' },
      { id: 'tf-map-reset', label: 'Keep every level as reported', disabled: !Object.keys(opts.levels).length }] });
}
function wireMapTools(host, map, redraw) {
  const save = fn => { update(st => { st.evidenceMap = fn({ ...(st.evidenceMap || {}) }); return st; }); redraw(); };
  host.querySelector('#tf-map-col2')?.addEventListener('change', e => save(m => ({ ...m, col2: e.target.value || undefined })));
  host.querySelector('#tf-map-group')?.addEventListener('change', e => save(m => ({ ...m, group: e.target.value ? { field: e.target.value, how: m.group?.how || 'value' } : undefined })));
  host.querySelector('#tf-map-how')?.addEventListener('change', e => save(m => ({ ...m, group: { ...m.group, how: e.target.value } })));
  host.querySelector('#tf-map-nr')?.addEventListener('click', () => save(m => ({ ...m, mergeUnknown: m.mergeUnknown === false })));
  host.querySelector('#tf-map-reset')?.addEventListener('click', () => save(m => ({ ...m, levels: {} })));
  // Merge levels: a field (the rows, each crossing field), its level, the level it joins
  const merge = (id, from, to) => save(m => ({ ...m, levels: { ...(m.levels || {}), [id]: { ...(m.levels?.[id] || {}), [from]: to } } }));
  host.querySelector('#tf-map-merge')?.addEventListener('click', e => {
    const anchor = e.currentTarget;
    const field = (id, label, levels) => {
      const targets = from => levels.filter(level => level !== from).map(to => ({ label: 'Into ' + to, run: () => merge(id, from, to) }));
      if (levels.length <= 12) return { label, submenu: levels.map(from => ({ label: from, submenu: targets(from) })) };
      return { label, run: () => showMenu(anchor, levels.map(from => ({ label: from, searchable: true, run: () => showMenu(anchor, targets(from)) }))) };
    };
    showMenu(anchor, [field(map.rowField.id, 'Rows', map.rows), ...map.blocks.map(b => field(b.field.id, b.field.label, b.cols))]);
  });
}

/** A kept result's tables as its own page shows them: a head row and its rows, its sentence and method under them. */
function resultTablesHtml(r) {
  const notes = [r.sentence, r.method].filter(Boolean);
  return '<div class="panel"><div id="tf-result-tables"></div>' + (notes.length ? '<div class="panel-body"><ul class="ep-notes">'
    + notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul></div>' : '') + '</div>';
}

/**
 * A synthesis without meta-analysis's rows: the printed figure's own table when the folder holds it (`choice.data`, found once by
 * views/outputs.mjs drawPrinted) and it reads, its names and results as printed; else the evidence table's (lib/swim-events.mjs).
 */
export async function swimRowsFor(s, choice, folder) {
  const se = await import('../lib/swim-events.mjs'), app = se.swimEventRows(se.swimEvents(s, choice));
  if (choice?.data && folder) {
    try { return se.rowsFromData(JSON.parse(new TextDecoder().decode(await folder.read(choice.data))), app) || app; } catch { /* a file that no longer reads: the evidence table's */ }
  }
  return app;
}

function notesHtml(notes, id, ordered, page = 1) {
  if (!notes?.length) return '';
  const shown = pageOf(notes, page), start = (shown.page - 1) * PAGE_SIZE + 1;
  const list = shown.items.map(text => `<li>${esc(text)}</li>`).join('');
  return (ordered ? `<ol class="ep-notes" start="${start}">${list}</ol>` : `<ul class="ep-notes swe-notes">${list}</ul>`)
    + pager({ id, page: shown.page, pages: shown.pages, total: notes.length, label: 'notes' });
}

function wireNotes(host, notes, id, ordered = false) {
  wirePager(host, id, next => { host.innerHTML = notesHtml(notes, id, ordered, next); wireNotes(host, notes, id, ordered); });
}

/** Keep the study, treatment and cohort columns on every page of outcomes, and repeat the group and study at a vertical page break. */
function swimTableHtml(r, rowPage, columnPage) {
  const rows = pageOf(r.body, rowPage), indices = r.head.map((_, i) => i);
  const outcomes = pageOf(indices.slice(4), columnPage, SUMMARY_PAGE_SIZE);
  const keys = [...indices.slice(0, 4), ...outcomes.items], offset = (rows.page - 1) * PAGE_SIZE;
  const num = i => i >= 2 ? ' class="swe-n"' : '';
  const group = (name, pre = '') => `<tr class="swe-group${pre}"><th scope="colgroup" colspan="${keys.length}">${esc(name)}</th></tr>`;
  let groupName = '', studyName = '';
  if (offset && rows.items[0]?.kind !== 'group') {
    for (let j = offset - 1; j >= 0; j--) {
      const previous = r.body[j];
      if (previous.kind === 'group') { groupName = previous.cells[0]; break; }
      if (!studyName && previous.cells[0]) studyName = previous.cells[0];
    }
  }
  const body = rows.items.map((item, i) => {
    const pre = r.body[offset + i + 1]?.kind === 'group' ? ' swe-pre' : '';
    if (item.kind === 'group') return group(item.cells[0], pre);
    const cls = ((item.kind === 'direction' ? 'swe-dir' : '') + pre).trim();
    return `<tr${cls ? ` class="${cls}"` : ''}>${keys.map(k => k === 0
      ? `<th scope="row">${esc(item.cells[0] || (i === 0 ? studyName : ''))}</th>`
      : `<td${num(k)}>${esc(item.cells[k] ?? '')}</td>`).join('')}</tr>`;
  }).join('');
  const table = tableRegion({ label: 'Synthesis without meta-analysis', sticky: true, html: `<table class="ep-table swe-table"><thead><tr>${keys.map(k => `<th scope="col"${num(k)}>${esc(r.head[k])}</th>`).join('')}</tr></thead>
    <tbody>${groupName ? group(groupName) : ''}${body}</tbody></table>` });
  return table + pager({ id: 'tf-swim-rows', page: rows.page, pages: rows.pages, total: r.body.length, label: 'rows' })
    + pager({ id: 'tf-swim-columns', page: outcomes.page, pages: outcomes.pages, total: Math.max(0, indices.length - 4), size: SUMMARY_PAGE_SIZE, label: 'outcomes' });
}

export function swimEventsHtml(result) {
  if (!result.head.length) return '<p class="out-none meta">Its studies are no longer in the project</p>';
  return `<div class="panel"><div class="panel-body"><div data-swim-table>${swimTableHtml(result, 1, 1)}</div>
    <div data-result-notes>${notesHtml(result.notes, 'tf-swim-notes', false)}</div></div></div>`;
}

export function mountSwimEvents(host, result) {
  host.innerHTML = swimEventsHtml(result);
  const table = host.querySelector('[data-swim-table]');
  if (!table) return;
  function wire(page, columns) {
    const paint = (nextRow, nextColumn) => { table.innerHTML = swimTableHtml(result, nextRow, nextColumn); wire(nextRow, nextColumn); };
    wirePager(table, 'tf-swim-rows', next => paint(next, columns));
    wirePager(table, 'tf-swim-columns', next => paint(page, next));
  }
  wire(1, 1);
  wireNotes(host.querySelector('[data-result-notes]'), result.notes, 'tf-swim-notes');
}

/** "Open in …": the drawable's own page, on the drawing. */
export async function openSource(d, ctx) {
  if (d.view === 'reporting') return ctx.openReporting ? ctx.openReporting(d.section || 'flow') : ctx.go('reporting');
  if (d.view === 'appraisal') { if (d.tool) openCharts(d.tool); return ctx.go('appraisal'); }
  if (d.view === 'analysis') {
    const analysis = await import('./analysis.mjs');
    if (d.draw === 'survival') analysis.select('survival');
    else if (d.slot || d.outcome) analysis.selectSlot(d.slot || d.outcome);
    return ctx.go('analysis');
  }
  if (d.view === 'datasets' && d.draw === 'dataset') {
    const datasets = await import('./datasets.mjs');
    if (!datasets.selectKeptResult(d.id)) return ctx.say?.('The source dataset is unavailable.');
  }
  if (d.view === 'syntheses' && d.app) {
    const syntheses = await import('./syntheses.mjs');
    if (!syntheses.selectFigure(d.app)) return ctx.say?.('The source combination is unavailable.');
  }
  if (d.view === 'certainty') { const c = await import('./certainty.mjs'); c.select?.(d.section); return ctx.go('certainty'); }
  return ctx.go(d.view);
}

/** A printed version shown on its own: an image of the folder as it is, read when the item opens (PNG, JPEG, SVG, GIF, WebP). */
export async function imageOf(folder, row) {
  const ext = ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp'].find(x => row.paths?.[x]);
  if (!folder || !ext) return '';
  try {
    const bytes = await folder.read(row.paths[ext]);
    if (ext === 'svg') return sanitizeSvg(new TextDecoder().decode(bytes));
    // one URL per file, given back when the file changes or the cap is passed (lib/blob-urls.mjs): a new one per visit was never revoked
    const url = (await import('../lib/blob-urls.mjs')).blobUrl(`print:${row.paths[ext]}`, bytes, `image/${ext === 'jpg' ? 'jpeg' : ext}`);
    return `<img class="tf-print-img" src="${esc(url)}" alt="${esc(baseOf(row.paths[ext]))}">`;
  } catch { return ''; }
}

export { typeWord };
