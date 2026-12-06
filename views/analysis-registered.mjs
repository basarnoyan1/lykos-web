// An analysis run made outside Lykos by the project's own scripts and registered (tools/lykos-register.mjs analysis, change op
// register_output; lib/review-state.mjs externalOutputs): the Analysis page lists it first and shows it as read. 1 Nov 2026: the sham review's
// Overview said "6 analyses" from the cited run while the Analysis page said "Pooled effect, Not set up". A reading page on one text
// edge (views/manuscript-registered.mjs has the same rows): the run's date and file, whether the data changed since, its analyses, its
// figures and its scripts.
import { lib_html$esc as esc, lib_html$renderMarkdown as renderMarkdown } from "../boot.mjs";
import { lib_dates$when as when, lib_dates$plural as plural } from "../boot.mjs";
import { externalOutputs, staleText } from '../lib/review-state.mjs';
import { lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { headlineOf, resultsSections, resultsPreamble, sectionFor, sectionBlocks, excludesNull, nullOf } from '../lib/analysis-headlines.mjs';
import { outputsOfRun } from '../lib/trace-links.mjs';
import { unitValueIds, unitStudies, keyUnit } from '../lib/run-reads.mjs';
import { lib_cells$addressOf as addressOf, lib_cells$cellsByStudy as cellsByStudy, lib_cells$cellsMemoKey as cellsMemoKey, lib_cells$hasValueSection as hasValueSection, lib_cells$valueOf as valueOf, lib_cells$addressParts as addressParts } from "../boot.mjs";
import { store$get as get } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { cellTable, wireDataTables, figureOf, sigOf, sigLegend, tableId } from '../lib/data-table.mjs';

/** The cited analysis run with what changed after it was built, or null. */
export const registeredAnalysis = (s, now = Date.now()) => externalOutputs(s, undefined, now).analysis || null;

const base = f => String(f || '').split('/').pop();
const section = (id, title, body) => body ? `<section class="msr-sec" aria-labelledby="anr-${id}-h"><h3 class="msr-h" id="anr-${id}-h">${esc(title)}</h3>${body}</section>` : '';
// a path in the folder opens in Files; a table or figure opens in Tables and figures (wired by mountRegisteredAnalysis)
const fileLink = (label, path, attr, title, find = '') => uiLink({ label, title, attrs: { [attr]: true, 'data-path': path, 'data-find': find } });
// a title that does not say what it is ("Same-instrument pools of the sham SMCR") is led by its kind, so it does not read as a subtitle
const kindLed = o => (/^(?:e|s)?(?:table|figure|fig\.)\b/i.test(o.title || '') ? o.title : `${o.kind === 'table' ? 'Table' : 'Figure'}: ${o.title}`);
const outputLink = o => uiLink({ label: kindLed(o), title: `Open the ${o.kind}`, attrs: { 'data-an-output': o.id } });
// a table or figure made from the run, as a line: its title, which opens it
const outputLine = o => `<span class="anr-out" data-an-of="${esc(o.id)}">${outputLink(o)}</span>`;
const minus = t => String(t || '').replace(/(^|[\s(;,])-(?=\d)/g, '$1\u2212');   // "PI -1.00 to 1.65" is printed with a minus sign

/**
 * The page for a cited run `e` (registeredAnalysis), on the day `now`. `text` is the results file's text (the rows then carry what
 * each analysis found, lib/analysis-headlines.mjs); `outputs` the tables and figures made from the run (lib/trace-links.mjs outputsOfRun).
 *
 * A results hub (the owner, 30 Nov 2026: an app-style results hub instead of the report, the report a button away in the title bar): once
 * the file is read, a row for each of its sections in its order, the estimate a section opens with on columns of figures, what else it
 * holds counted, and a press opening the section in place: its prose, each of its tables as a results table (sorted, filtered, paged,
 * copied), its results marked, the tables and figures made from it. Nothing is recomputed: every figure is the file's.
 */
export function registeredAnalysisHtml(e, now = Date.now(), { text = null, outputs = null, run = null } = {}) {
  if (!e) return '';
  const folder = String(e.file || '').split('/').slice(0, -1).join('/');
  const hub = text ? hubOf(text, e) : null;
  // A table, a row an analysis (owner, 21 Nov 2026: "this still looks very bad" of a list of names with their tables as rows between
  // them). Until the results file is read (or where no folder gives it) the table is its names alone.
  // A stated result is a statistic, not a sentence (owner, 21 Nov 2026): what is estimated, the estimate, its confidence interval, its
  // prediction interval, the trials and the p value stand each on a column of figures, as the file wrote them. A column no row fills
  // (no prediction interval, no p value in the run) is not drawn.
  const stats = hub ? hub.rows.map(r => r.head?.stat || null) : [];
  const has = k => stats.some(st => st && (Array.isArray(st[k]) ? st[k].length : st[k]));
  const range = r => (r ? `${minus(r[0])} to ${minus(r[1])}` : '');
  const level = stats.find(Boolean)?.level || '95';
  const COLS = [
    ['measure', 'Measure', st => st.label.replace(/^[a-z]/, c => c.toUpperCase()), ''],   // sentence case: "slope" is written Slope (owner, 21 Nov 2026)
    ['est', 'Estimate', st => minus(st.estimate), ' anr-fig'],
    ['ci', `${level}% CI`, st => range(st.ci), ' anr-fig'],
    ...(has('pi') ? [['pi', 'Prediction interval', st => range(st.pi), ' anr-fig']] : []),
    ...(has('trials') ? [['k', 'Trials', st => st.trials, ' anr-fig']] : []),
    ...(has('p') ? [['p', 'P value', st => st.p, ' anr-fig']] : []),
  ];
  // The head is a strip of facts, a label over each (owner, 21 Nov 2026): where the results are, whether the data changed since the run
  // (the warning tone when it did, and what changed: the writes after it, or that its inputs differ), and what the run holds.
  const state = e.stale ? `Data changed since the run: ${staleText(e)}` : 'Run on the data as it is now';
  const madeIds = new Set([...(e.sections || []).flatMap(n => outputs?.bySection?.[n] || []), ...(outputs?.other || [])].map(o => o.id));
  const withResult = (e.sections || []).filter(n => hub?.rows.find(r => r.names.includes(n))?.head).length;
  const nAnalyses = (e.sections || []).length, nMade = madeIds.size + (e.figures || []).length;
  const facts = [
    ['Folder', folder ? fileLink(folder, folder, 'data-an-dir', 'Open the folder in Files') : '', ' data-wide'],
    ['Scripts', e.scripts ? esc(`${e.scripts}${e.scriptFiles ? `, ${plural(e.scriptFiles, 'file')}` : ''}`) : ''],
    ['Status', esc(state), e.stale ? ' data-wide data-tone="working"' : ''],
    ['Analyses', nAnalyses ? esc(withResult ? `${nAnalyses}, ${withResult} with an estimate` : String(nAnalyses)) : ''],
    ['Tables and figures', nMade ? String(nMade) : ''],
  ].filter(([, v]) => v);
  const title = hub?.title || `Analysis run of ${e.ran ? when(e.ran, now) : base(e.file)}`;
  const head = `<header class="msr-intro"><h2 class="msr-title">${esc(title)}</h2>
    <dl class="anr-facts">${facts.map(([k, v, attrs = '']) => `<div${attrs}><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl></header>`;
  const madeOf = names => { const seen = new Set(); return names.flatMap(n => outputs?.bySection?.[n] || []).filter(o => !seen.has(o.id) && seen.add(o.id)); };
  // the bare rows, until the results are read: the analysis's name and the tables and figures made from it
  const bareRows = (e.sections || []).map(name => {
    const made = outputs?.bySection?.[name] || [];
    return `<div class="anr-entry" role="row" data-an-section="${esc(name)}" data-path="${esc(e.file)}" data-find="${esc(name)}">`
      + `<div class="anr-name" role="cell">${fileLink(name, e.file, 'data-an-file', 'Open this section of the results in Files', name)}</div>`
      + `<div class="anr-made" role="cell">${made.map(outputLine).join('')}</div></div>`;
  });
  const table = (id, label, body, headRow = '', kind = '') => `<div class="anr-table" id="anr-${id}" role="table" aria-label="${esc(label)}"${kind}>${headRow}${body}</div>`;
  // With the results read, a results table a reader can sort, filter and copy (the owner, 28 Nov 2026: every Analysis table interactive, as
  // Explore's are): the section's name (a press opens it in place), a column of figures for each statistic, then what the section holds.
  // A p value is marked as Explore marks one (lib/data-table.mjs sigOf), with no adjustment: the analyses are separate questions. An estimate
  // whose interval excludes no effect (0, or 1 for a ratio) is the heavier figure.
  const pOf = st => figureOf(st?.p);
  const sigs = stats.map(st => sigOf(pOf(st)));
  const analysesTable = () => cellTable({ id: 'anr-analyses', label: 'Analyses', file: `Analyses of ${base(e.file) || 'the run'}`, cls: 'an-res anr-res', noun: 'sections',
    head: [{ key: 'name', label: 'Section', cls: 'anr-c-name' }, ...COLS.map(([k, label, , cls]) => ({ key: k, label: k === 'p' ? 'p vs no effect' : label, cls: `anr-${k}${cls}`.trim(), cellCls: `anr-${k}${cls}`,
      title: k === 'p' ? 'Whether the estimate differs from no effect: zero for a difference or a slope, one for a ratio' : undefined })),
      { key: 'holds', label: 'Contents', cls: 'anr-holds', cellCls: 'anr-holds', title: 'What the section holds beside its estimate' },
      { key: 'marked', label: 'Marked', cls: 'anr-marked anr-fig', cellCls: 'anr-marked anr-fig', title: 'Results in the section whose interval excludes no effect or whose p is below 0.05' }],
    rows: hub.rows.map((r, i) => {
      const st = stats[i], made = madeOf(r.names), holds = holdsWords(r, made);
      return { attrs: { 'data-an-section': r.title }, title: r.head?.text || '', open: `${i}:${r.title}`, detail: () => sectionDetail(e, r, i, made, run),
        cells: [{ html: esc(r.title), text: r.title, sort: i },
          ...COLS.map(([k, , get]) => {
            const t = st ? String(get(st) ?? '') : '';
            if (k === 'p') return { html: esc(t), text: t, sort: pOf(st), sig: sigs[i] };
            if (k === 'est') return { html: t && r.headExcludes ? `<strong>${esc(t)}</strong>` : esc(t), text: t, sort: figureOf(t) };
            return { html: esc(t), text: t };
          }),
          { html: esc(holds), text: holds },
          { html: r.marked ? String(r.marked) : '', text: r.marked ? String(r.marked) : '', sort: r.marked || null }] };
    }) });
  const anySig = sigs.some(Boolean);
  const analysesHtml = hub
    ? `<section class="msr-sec" aria-label="Analyses">${analysesTable()}${anySig ? sigLegend({ adjust: '' }) : ''}</section>`
    : !bareRows.length ? ''
    : `<section class="msr-sec" aria-label="Analyses">${table('analyses', 'Analyses', bareRows.join(''), '<div class="anr-labels" role="row"><span role="columnheader">Analysis</span><span role="columnheader">Tables and figures</span></div>', ' data-bare')}</section>`;
  const lines = (id, label, items) => (items.length ? table(id, label, items.map(x => `<div class="anr-entry" role="row"><div class="anr-name" role="cell">${x}</div></div>`).join(''), '', ' data-list') : '');
  const otherList = lines('other', 'Also made from this run', (outputs?.other || []).map(outputLine));
  const figures = lines('figures', 'Figures', (e.figures || []).map(f => `<span class="anr-out" data-an-figure="${esc(f)}">${fileLink(base(f), f, 'data-an-file', `Open ${f} in Files`)}</span>`));
  return `<div class="msr anr">${head}${analysesHtml}${section('other', 'Also made from this run', otherList)}${section('figures', 'Figures', figures)}</div>`;
}


// ---- the hub: the results file's sections, their blocks and marks ---------------------------------------------------------------
const P_HEAD = /(?:^|[\s,(])p(?=$|[\s,)])/i, CI_HEAD = /\bCI\b/;
/** A table's columns: which state a p value and which an estimate with its interval, and the no effect of each. */
const columnsOf = head => head.map(h => ({ p: P_HEAD.test(h), ci: CI_HEAD.test(h) && !P_HEAD.test(h) && nullOf(h) != null, nul: nullOf(h) }));
/** A table row's marks: per cell 'p' (p below 0.05), 'ci' (the interval excludes no effect) or ''. */
const marksOf = (cols, cells) => cells.map((c, j) => (cols[j]?.p ? (sigOf(figureOf(c)) ? 'p' : '') : cols[j]?.ci ? (excludesNull(c, cols[j].nul) ? 'ci' : '') : ''));

let hubMemo = { text: null, file: null, sections: null, hub: null };
/**
 * The results file as the hub's rows (memoized on the text and the run): `{ title, rows: [{ title, lines, blocks, head, headExcludes,
 * names, tables, tableRows, marked }] }`. `names` are the cited run's analyses the section stands for (lib/analysis-headlines.mjs sectionFor).
 */
export function hubOf(text, e) {
  if (hubMemo.text === text && hubMemo.file === e.file && hubMemo.sections === e.sections) return hubMemo.hub;
  const secs = resultsSections(text), pre = resultsPreamble(text), names = e.sections || [];
  const rowOf = (title, lines, own) => {
    const blocks = sectionBlocks(lines), tables = blocks.filter(b => b.kind === 'table');
    for (const t of tables) { t.cols = columnsOf(t.head); t.marks = t.rows.map(r => marksOf(t.cols, r)); }
    const head = headlineOf(lines), st = head?.stat;
    const headExcludes = Boolean(st && excludesNull(`${st.estimate} (${st.ci[0]} to ${st.ci[1]})`, nullOf(st.label)));
    const marked = tables.reduce((n, t) => n + t.marks.filter(m => m.some(Boolean)).length, 0) + (headExcludes || sigOf(figureOf(st?.p)) ? 1 : 0);
    return { title, lines, blocks, head, headExcludes, names: own, tables: tables.length, tableRows: tables.reduce((n, t) => n + t.rows.length, 0), marked };
  };
  const rows = [];
  if (pre.lines.some(l => l.trim())) rows.push(rowOf('About the run', pre.lines, []));
  const placed = new Set();
  for (const sec of secs) {
    const own = names.filter(n => sectionFor(n, secs) === sec);
    own.forEach(n => placed.add(n));
    rows.push(rowOf(sec.title, sec.lines, own));
  }
  // a cited analysis the file has no heading for keeps its row, with the tables and figures made from it
  for (const n of names) if (!placed.has(n)) rows.push(rowOf(n, [], [n]));
  const hub = { title: pre.title, rows };
  hubMemo = { text, file: e.file, sections: e.sections, hub };
  return hub;
}

/** What a section holds beside its headline: its tables and their rows, else its text; and the tables and figures made from it. */
function holdsWords(r, made) {
  const parts = [];
  if (r.tables === 1) parts.push(`Table, ${plural(r.tableRows, 'row')}`);
  else if (r.tables > 1) parts.push(`${r.tables} tables, ${plural(r.tableRows, 'row')}`);
  else if (!r.head && r.blocks.some(b => b.kind === 'text')) parts.push('Text');
  if (made.length) parts.push(`${made.length} made from it`);
  return parts.join('; ');
}

/** A section opened in place: where it is in the results file, the tables and figures made from it, then its prose and its tables as the app's own. */
export function sectionDetail(e, r, i, made, run = null) {
  const about = r.title === 'About the run';
  const links = [e.file && r.lines.length ? `<span class="anr-out">${fileLink('Open in the results file', e.file, 'data-an-file', 'Open this section of the results in Files', about ? '' : r.title)}</span>` : '', ...made.map(outputLine)].filter(Boolean);
  let n = 0, anyP = false, anyCi = false, label = '';
  const body = r.blocks.map(b => {
    if (b.kind === 'label') { label = b.text; return `<p class="anr-sub">${esc(b.text)}</p>`; }
    if (b.kind === 'text') return `<div class="anr-prose">${renderMarkdown(b.text)}</div>`;
    const name = label || r.title, at = ++n;
    // a row the run recorded the units of (lib/analysis-run.mjs `tables`, row 84 (a)) opens its studies and the cells it read in Details
    const rec = run?.tables?.find(t => t.section === r.title && t.n === at);
    const rows = b.rows.map((cells, k) => ({ cells: cells.map((c, j) => {
      const m = b.marks[k][j], t = minus(c);
      if (j === 0 && rec?.rows?.[k]?.length && t) return { html: uiLink({ label: t, title: 'Show its studies and the values used', attrs: { 'data-anr-sec': r.title, 'data-anr-n': at, 'data-anr-k': k } }), text: c };
      if (m === 'p') anyP = true; else if (m === 'ci') anyCi = true;
      if (b.cols[j].p) return { html: esc(t), text: c, sort: figureOf(c), sig: m === 'p' ? 'strong' : null };
      return { html: m === 'ci' ? `<strong>${esc(t)}</strong>` : esc(t), text: c };
    }) }));
    return `<div class="anr-sec-table">${cellTable({ id: tableId('anr', i, r.title, at), label: name, file: `${name} (${base(e.file)})`, cls: 'an-res anr-sec-res', head: b.head.map(h => ({ label: h })), rows })}</div>`;
  }).join('');
  const legend = [anyP ? '** p < 0.05, unadjusted' : '', anyCi ? 'Bold: the interval excludes no effect (0, or 1 for a ratio)' : ''].filter(Boolean);
  return `<div class="anr-detail">${links.length ? `<div class="anr-made">${links.join('')}</div>` : ''}${body || '<p class="meta">Nothing more in the results file</p>'}${legend.length ? `<p class="meta ui-sig-legend">${esc(legend.join('. '))}.</p>` : ''}</div>`;
}

const dec = new TextDecoder();
let mounted = null;   // the page's context the run was drawn with last, for the title bar's Results file

/** The title bar's Results file: the cited run's results file opened in Files, as written (views/analysis.mjs). */
export async function openRunResults(s) {
  const e = registeredAnalysis(s);
  if (!e?.file || !mounted) return;
  const files = await import('./files.mjs');
  mounted.go?.('files');
  files.show(e.file, {});
}
let last = null;   // the results text read last: { file, size, text }, so a second visit draws its rows whole at once
let lastRun = null;   // the run record read last: { file, id, run } (run.json beside the results; its table rows' units, row 84 (a))

/** Draws the page on `el` for the project state `s`, reads the results file from the folder to put each analysis's headline on its row, and wires the links. */
export function mountRegisteredAnalysis(el, ctx, s) {
  mounted = ctx;
  const e = registeredAnalysis(s);
  if (!e) { el.innerHTML = ''; return; }
  const outputs = outputsOfRun(s, e.file, e.sections || []);
  const runFile = e.run?.file || '', runNow = () => (lastRun?.file === runFile && lastRun.id === e.run?.id ? lastRun.run : null);
  let shown = null;
  const draw = text => { shown = text; el.innerHTML = registeredAnalysisHtml(e, Date.now(), { text, outputs, run: runNow() }); wireDataTables(el, { say: ctx.say }); };
  draw(last?.file === e.file && last.size === e.size ? last.text : null);
  const folder = activeFolder();
  // the run's record, for the rows of its tables (read once per run; the page is drawn again when it arrives after the text)
  if (folder?.read && runFile && !runNow()) folder.read(runFile).then(bytes => {
    let run = null;
    try { run = JSON.parse(dec.decode(bytes)); } catch { return; }
    if (!Array.isArray(run?.tables) || run.id !== e.run?.id) return;
    lastRun = { file: runFile, id: run.id, run: { tables: run.tables, trials: run.trials || [], valueIds: run.valueIds || [] } };
    if (el.isConnected && shown) draw(shown);
  }).catch(() => {});
  if (folder?.read && e.file) folder.read(e.file).then(bytes => {
    const text = dec.decode(bytes);
    if (last?.file === e.file && last.text === text) return;
    last = { file: e.file, size: e.size, text };
    if (el.isConnected) draw(text);
  }).catch(() => {});
  el.onclick = async ev => {
    const press = ev.target.closest?.('[data-anr-k]');
    if (press?.dataset?.anrK !== undefined && el.contains(press)) { showTableRow(ctx, runNow(), press); return; }
    const hit = ev.target.closest?.('[data-an-output], [data-an-file], [data-an-dir]');
    if (!hit || !el.contains(hit)) return;
    if (hit.dataset.anOutput) { const m = await import('./outputs.mjs'); m.openResult(hit.dataset.anOutput); ctx.go?.('outputs'); return; }
    const row = hit.closest('[data-an-section]'), path = hit.dataset.path || row?.dataset.path, find = hit.dataset.find || row?.dataset.find || '';
    if (!path) return;
    const files = await import('./files.mjs');
    ctx.go?.('files');
    files.show(path, hit.dataset.anDir !== undefined ? { dir: true } : find ? { find } : {});
  };
}

/**
 * A table row of the run pressed: its studies and the cells it read in Details (plan §2, "A row in Details"): the run's value ids of its
 * units, and, with the project `s`, every filled cell of those units and the run's study-level fields (a set over all extracted outcomes reads
 * cells the run's value ids, the verification lists' definition, leave out).
 */
export function tableRowSources(run, section, n, k, s = null) {
  const units = run?.tables?.find(t => t.section === section && t.n === n)?.rows?.[k];
  if (!units?.length) return null;
  const ids = unitStudies(run, units), keys = new Map(ids.map(id => [id, new Set()]));
  const add = key => keys.get(addressParts(key).study)?.add(key);
  unitValueIds(run, units).forEach(add);
  if (s && hasValueSection(s)) {
    const at = new Map((run.trials || []).map((p, i) => [p, i])), want = new Set(units), byPid = cellsOfStudies(s);
    const studyFields = new Set((run.valueIds || []).filter(x => keyUnit(x, at)?.study).map(x => addressParts(x).cell));
    for (const id of ids) for (const r of byPid.get(id) || []) {
      const v = valueOf(s, r), key = addressOf(r);   // the address is the value id a run names
      if (v?.reported == null || String(v.reported).trim() === '') continue;
      const u = keyUnit(key, at);
      if (u && (u.study ? studyFields.has(key.slice(id.length + 1)) : want.has(u.text))) add(key);
    }
  }
  return { ids, keys };
}
const studyIndex = new WeakMap();
/** The project's cells by study (lib/cells.mjs cellsByStudy), made once per values section. */
function cellsOfStudies(s) {
  const k = cellsMemoKey(s);
  let m = studyIndex.get(k);
  if (!m) { m = cellsByStudy(s); studyIndex.set(k, m); }
  return m;
}
function showTableRow(ctx, run, el) {
  const got = tableRowSources(run, el.dataset.anrSec, Number(el.dataset.anrN), Number(el.dataset.anrK), get());
  if (got?.ids.length) ctx.showRowSources?.({ label: el.textContent.trim(), ...got, from: 'changes', alive: () => el.isConnected });
}
