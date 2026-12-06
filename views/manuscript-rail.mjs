// Manuscript: the tools of the inspector (Cite, Insert a result, Checks, Files, Review, Outline) and their wiring, including the
// proposals: a model's revision of a paragraph, its drafted section, the citation fixes (views/manuscript.mjs lists them in inspect()).
import { editReference } from '../lib/reference-editor.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { draftSection } from '../lib/helpers.mjs';
import { projectContext, reviseParagraph, diffWords } from '../lib/assist.mjs';
import { store$get as get, store$update as update, store$projects as projects, store$projectGeneration as projectGeneration, store$projectEpoch as projectEpoch, store$recoveryOwner as recoveryOwner } from "../boot.mjs";
import { submissionRoles } from '../lib/submission-checks.mjs';
import { manuscriptOutline } from '../lib/manuscript-outline.mjs';
import { lib_manuscript$blankBlock as blankBlock, lib_manuscript$runs as runs, lib_manuscript$citeToken as citeToken, lib_manuscript$resultToken as resultToken, lib_manuscript$hashText as hashText, lib_manuscript$numbering as numbering } from "../boot.mjs";
import { checkManuscript } from '../lib/manuscript-checks.mjs';
import { manuscriptFlowNumbers } from '../lib/flow-numbers.mjs';
import { withPackage } from '../lib/package-cites.mjs';
import { checkCitations, registryKey } from '../lib/reference-list.mjs';
import { verifyIdentifiers } from '../lib/ref-lookup.mjs';
import { proposeCitationFixes, citationFixes } from '../lib/citation-proposals.mjs';
import { lib_dates$day as day, lib_dates$plural as plural } from "../boot.mjs";
import { sentenceCase } from '../lib/manuscript-structure.mjs';
import { prismaData } from '../lib/prisma-counts.mjs';
import { IPD_FIELDS } from '../lib/prisma-ipd.mjs';
import { putFile, getFile } from '../lib/files.mjs';
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$uiRegion as uiRegion } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_html$emptyState as emptyState, lib_html$proposalBox as proposalBox } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$formField as formField, lib_ui_components$pagedTable as pagedTable, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_model_settings$settings as settings, lib_model_settings$modelFor as modelFor } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { parseDelimited, writeDelimited } from '../lib/spreadsheet.mjs';
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { wireSubmission } from './manuscript-submission.mjs';
import { people as realPeople, titlePageStale, TITLE_GEN } from '../lib/author-list.mjs';
import { checkReferenceStyle } from '../lib/reference-style-check.mjs';
import { removeWithUndo } from '../lib/undo-removal.mjs';
import { structure, doc, citationStyle, refStyle, blocksOf, keptNow, headingText, libraryRecords, ASSET_KINDS, assetLabel, MS, H } from './manuscript-core.mjs';
import { lib_search_ranking$hasText as hasText } from "../boot.mjs";

const commitDoc = (...a) => H.commitDoc(...a);
const restoreTextSelection = (...a) => H.restoreTextSelection(...a);
const insertAtCaret = (...a) => H.insertAtCaret(...a);
const setPicker = (...a) => H.setPicker(...a);
const insertText = (...a) => H.insertText(...a);

const sectionCollapsed = new Set();   // sections of the outline folded away

const n = x => Number(x).toLocaleString('en');

export const resultsMeta = resultList => plural(matchingResults(resultList).length, 'result');

// ---- the tools: sections of the inspector ----------------------------------
// Cite, Insert a result, Checks (with Journal and Submission readiness), Files, Review and Sections are sections of the shell's inspector
// (inspect() above), not a panel of the page: the page keeps its width, the inspector docks or comes over it as it does for every view.

export function sectionPanel(d) {
  const blocks = d.blocks || [];
  const outline = manuscriptOutline(d);
  // the paper's title, set as a heading, is not a section of it (lib/submission-checks.mjs reads it as the title)
  const roles = submissionRoles(blocks);
  outline.nodes = outline.nodes.filter(n => roles[n.index] !== 'title');
  const heads = outline.nodes.map(n => ({ b: n.block, i: n.index }));
  if (!heads.length) return emptyState({ title: 'No sections', size: 'inline' });
  const selected = heads.find(x => x.b.id === MS.sectionPick) || heads[0];
  MS.sectionPick = selected.b.id;
  const p = selected.b.props || {};
  const tree = (nodes, depth = 0) => `<ul class="ms-section-tree">${nodes.map(n => treeNode(n, depth)).join('')}</ul>`;
  const treeNode = (n, depth) => {
    const id = n.block.id, collapsed = sectionCollapsed.has(id);
    return `<li><div class="ms-section-item" style="--section-depth:${depth}">
      ${n.children.length ? `<button class="ms-section-toggle icon" data-ms-section-toggle="${esc(id)}" aria-label="${esc(`Subsections of ${headingText(n.block.text)}`)}" aria-expanded="${!collapsed}" aria-controls="ms-section-children-${esc(id)}">${icon(collapsed ? 'chevron-right' : 'chevron-down')}</button>` : '<span class="ms-section-toggle-space" aria-hidden="true"></span>'}
      <button type="button" data-ms-section="${esc(id)}"${id === selected.b.id ? ' class="on" aria-current="true"' : ''}><span>${esc(sentenceCase(headingText(n.block.text), keptNow()) || 'Untitled section')}</span><small${n.children.length ? ' title="Including subsections"' : ''}>${n.words} words</small></button></div>
      ${n.children.length ? `<div id="ms-section-children-${esc(id)}"${collapsed ? ' hidden' : ''}>${tree(n.children, depth + 1)}</div>` : ''}</li>`;
  };
  return `<div class="ms-sections">
    <nav aria-label="Manuscript sections">${tree(outline.roots)}</nav>
    <div class="ms-section-props"><h3>${esc(selected.b.text)}</h3>
      ${formField('Alignment', `<select data-ms-prop="jc"><option value="">From style</option><option value="left"${p.jc === 'left' ? ' selected' : ''}>Left</option><option value="center"${p.jc === 'center' ? ' selected' : ''}>Center</option><option value="both"${p.jc === 'both' ? ' selected' : ''}>Justified</option></select>`)}
      ${formField('Space before (pt)', `<input data-ms-prop="before" inputmode="numeric" maxlength="3" value="${Number.isFinite(Number(p.before)) ? Number(p.before) : 0}">`)}
      ${formField('Space after (pt)', `<input data-ms-prop="after" inputmode="numeric" maxlength="3" value="${Number.isFinite(Number(p.after)) ? Number(p.after) : 0}">`)}
      <label class="ms-section-check"><input data-ms-prop="pageBreakBefore" type="checkbox"${p.pageBreakBefore ? ' checked' : ''}>Start on new page</label>
    </div>
  </div>`;
}

let refOrder = 'cited', refPage = 1;
const REF_PAGE = 6;
const RESULT_PAGE = 6;
const resultOpen = new Set(), resultPages = new Map();
let resultProject = null;
const ipdResultCategory = r => {
  const field = IPD_FIELDS.find(f => `ipd.${f.id}` === r.key);
  return field?.phase === 'Obtaining data'
    ? (field.id.includes('participants') ? 'Participant data' : 'Study data')
    : field?.phase || 'Other results';
};
// A result group's pager is named after its branch; this maps the pager's id back to the branch (rebuilt on every draw).
const resultPagers = new Map();
/** The results the search leaves, in the order the project lists them. */
const matchingResults = resultList => { const q = MS.pick.toLowerCase(); return resultList.filter(r => !q || hasText(`${r.group} ${r.label} ${r.key} ${r.text}`, q)); };
/** Insert a result: one shared disclosure per group (and per IPD category), each a page of rows and the shared pager. */
export function resultsBody(resultList) {
  syncProject();
  resultPagers.clear();
  const res = matchingResults(resultList);
  if (!res.length) return emptyState({ title: MS.pick ? 'Nothing matches' : 'No results', size: 'inline' });
  const branch = (name, items, path, content) => disclosure({ title: name, count: items.length, body: content, open: resultOpen.has(path), className: 'ms-result-branch', attrs: { 'data-result-branch': path } });
  const rows = (name, items, path) => {
    const page = pageOf(items, resultPages.get(path) || 1, RESULT_PAGE);
    const id = `ms-res-${resultPagers.size + 1}`;
    resultPagers.set(id, path);
    // A result is a row (its name, its value under it); the row inserts it, from the pointer or with Enter.
    return `${uiList({ id: `${id}-rows`, label: name, attrs: { 'data-ms-results': true },
      rows: page.items.map(r => uiRow({ attrs: { 'data-ins-res': r.key, tabindex: 0 }, main: { html: esc(r.label), detail: [esc(r.text)] } })) })}
      ${pager({ id, page: page.page, pages: page.pages, total: items.length, label: 'results', size: RESULT_PAGE })}`;
  };
  const groups = [...new Set(res.map(r => r.group))];
  return `<div class="ms-result-groups">${groups.map(g => {
    const items = res.filter(r => r.group === g), path = JSON.stringify([g]);
    const content = g === 'PRISMA-IPD' && items.length > RESULT_PAGE
      ? `<div class="ms-result-subgroups">${[...new Set(items.map(ipdResultCategory))].map(category => {
        const branchItems = items.filter(r => ipdResultCategory(r) === category), branchPath = JSON.stringify([g, category]);
        return branch(category, branchItems, branchPath, rows(category, branchItems, branchPath));
      }).join('')}</div>` : rows(g, items, path);
    return branch(g, items, path, content);
  }).join('')}</div>`;
}
/** A project of its own starts with its groups closed and on their first pages. */
function syncProject() {
  if (resultProject !== projects().current) { resultProject = projects().current; resultOpen.clear(); resultPages.clear(); }
}
const REF_ORDERS = [['cited', 'Cited order'], ['az', 'A–Z']];

/** Cite: one search over references and results (the results are the next section's); under it the references, which a search redraws. */
export function citeTool(library) {
  return `${uiBar({ kind: 'tools', label: 'Search references and results', id: 'ms-cite-tools',
    filters: [{ type: 'search', id: 'ms-pick', label: 'Search references and results', placeholder: 'Search references and results', value: MS.pick, width: 'flex' }] })}
    <div id="ms-insert-body">${referencesBody(library)}</div>`;
}

/**
 * The references as one list: a head (how many are cited, the order) that picked references replace with their own bar in the
 * same place, the cited ones in the chosen order, then those not cited under their own quiet heading.
 */
function referencesBody(library) {
  syncProject();
  const q = MS.pick.toLowerCase();
  const numbers = numbering(blocksOf(), withPackage(get(), blocksOf(), doc())), numbered = citationStyle() === 'numbered';
  // The references the manuscript can cite: included ones, those it already cites, and any others a search finds.
  const recs = library.filter(p => (q ? hasText(`${p.label} ${p.title} ${(p.authors || []).join(' ')}`, q) : p.included || numbers.has(p.key)));
  const az = (a, b) => String(a.label || a.title || a.key).localeCompare(String(b.label || b.title || b.key));
  const cited = recs.filter(p => numbers.has(p.key)).sort(refOrder === 'cited' ? (a, b) => numbers.get(a.key) - numbers.get(b.key) : az);
  const uncited = recs.filter(p => !numbers.has(p.key)).sort(az);
  const sorted = [...cited, ...uncited];
  if (!sorted.length) return emptyState({ icon: 'search', title: q ? 'Nothing matches' : 'Nothing to insert', size: 'inline' });
  if (MS.revealKey) { const i = sorted.findIndex(p => p.key === MS.revealKey); if (i >= 0) refPage = Math.floor(i / REF_PAGE) + 1; }
  const page = pageOf(sorted, refPage, REF_PAGE);
  refPage = page.page;

  const n = MS.chosen.size;
  const head = uiRegion({ id: 'ms-ref-region', label: 'References', active: n ? 1 : 0, bars: [
    uiBar({ kind: 'head', label: 'References', id: 'ms-ref-head', status: { id: 'ms-ref-count', text: `${cited.length} of ${sorted.length} cited`, ch: 18 },
      actions: [{ picker: true, id: 'ms-ref-sort', label: 'Sort', role: 'quiet', icon: 'sort', value: REF_ORDERS.find(o => o[0] === refOrder)[1], options: REF_ORDERS }] }),
    uiBar({ kind: 'tools', label: 'Picked references', id: 'ms-cite-bar', status: { id: 'ms-cite-n', text: `${n} selected`, ch: 12 },
      actions: [{ id: 'cite-insert', label: 'Cite', role: 'primary' }, { id: 'cite-clear', label: 'Clear selection', icon: 'close', role: 'quiet', keep: true }] })] });
  // Those not cited follow under one quiet heading, drawn again at the top of each page they continue on.
  const rows = [];
  page.items.forEach((p, i) => {
    if (cited.length && !numbers.has(p.key) && (i === 0 || numbers.has(page.items[i - 1].key)))
      rows.push(uiBar({ kind: 'head', label: 'Not cited', id: 'ms-ref-uncited', cls: 'ms-ref-group', lead: { title: 'Not cited', level: 'h3' }, status: { id: 'ms-ref-uncited-n', text: String(uncited.length), ch: 4 } }));
    rows.push(refRow(p, numbers.get(p.key), numbered));
  });
  return `${uiList({ id: 'ms-ref-list', label: 'References', head, rows, attrs: { 'data-ms-refs': numbered ? 'numbered' : 'author-year' } })}
    ${pager({ id: 'ms-ref-pager', page: page.page, pages: page.pages, total: sorted.length, label: 'references', size: REF_PAGE })}`;
}

/** One reference: its number in the text (blank when not cited), its title, then who, where and the year in two lines at most; its actions in a menu. */
function refRow(p, num, numbered) {
  // who and where, then the year: one separator (the rows' own) with one gap
  const SEP = '<span class="ui-row-sep" aria-hidden="true"></span>';
  const who = [shortAuthors(p.authors), p.journalAbbr || p.journal].filter(Boolean).map(esc).join(SEP);
  const name = p.label || p.title || p.key;
  // The row is the target (a row of a list, as the start page's projects are): the pointer or Enter cites, so the fill, the ring and
  // the rules are the row's, More included. A picked row is filled and says so to a screen reader in its name.
  return uiRow({ cls: 'ms-ref-row', attrs: { 'data-cite-row': p.key, tabindex: 0, 'data-picked': MS.chosen.has(p.key) ? 'true' : undefined, 'aria-label': `${MS.chosen.has(p.key) ? 'Picked: ' : ''}${num != null && numbered ? `${num}. ` : ''}${p.title || name}` },
    main: { html: `<span class="ms-ref">${numbered ? `<span class="ms-ref-n">${num ?? ''}</span>` : ''}<span class="ms-ref-title" title="${esc(p.title || p.label || p.key)}">${esc(p.title || p.label || p.key)}</span><span class="ms-ref-meta" title="${esc([shortAuthors(p.authors), p.journalAbbr || p.journal, p.year].filter(Boolean).join(', '))}">${who ? `<span class="ms-ref-who">${who}</span>` : ''}${p.year ? `<span class="ms-ref-year">${who ? SEP : ''}${esc(p.year)}</span>` : ''}</span></span>` },
    end: uiRowEnd({ more: { label: `Actions for ${name}`, attrs: { 'data-ref-menu': p.id } } }) });
}

/** "Akgun, Mehmet Yigit" → "Akgun MY"; three or more authors end in et al. */
function shortAuthors(list) {
  const one = a => { const [last, first = ''] = String(a).split(','); return `${last.trim()} ${first.trim().split(/[\s.-]+/).filter(Boolean).map(w => w[0].toUpperCase()).join('')}`.trim(); };
  const a = (list || []).map(one).filter(Boolean);
  if (!a.length) return '';
  return a.length > 2 ? `${a[0]}, ${a[1]}, et al.` : a.join(', ');
}

const SEVERITY = { error: 'bad', warn: 'warn', note: 'ink-2' };

/** The checks Checks shows; the citation check (lib/reference-list.mjs) runs once for the list and the section. */
export function railChecks(s, d, blocks, library, resultList) {
  const cites = checkCitations(blocks, { library, citationCheck: d.citationCheck || {} });
  const issues = checkManuscript(blocks, { library, results: resultList, snapshot: d.snapshot || {}, authors: realPeople(s.paper?.authors).map(a => a?.name || a).filter(Boolean), citationResult: cites,
    flow: manuscriptFlowNumbers(s) });   // each flow number the text states, against the project and the figure (Fable review F8)
  issues.push(...checkReferenceStyle(cites, { style: refStyle() }).issues);   // the list's style consistency: a group of its own, silent when consistent
  // a title page generated from the author list (plan W9a) that the list has moved away from
  const page = blocks.find(b => b.gen === TITLE_GEN);
  if (page && titlePageStale(blocks, s.paper || {})) issues.push({ severity: 'warn', kind: 'title-page', message: 'The title page differs from the author list', blockId: page.id });
  return { issues, cites };
}

// One heading per cause: the typed list's findings under four, the rest by kind.
const ISSUE_GROUP = { citation: 'Citations', result: 'Linked results', stale: 'Stale results',
  'source-stale': 'Analysis inputs', 'source-untracked': 'Analysis inputs',
  unlinked: 'Typed numbers', statistics: 'Statistics', uncited: 'Uncited references', abbreviation: 'Abbreviations',
  wording: 'Wording', structure: 'Structure', flow: 'Flow numbers', retracted: 'Retractions', preprint: 'Preprints', 'duplicate-record': 'Duplicate records',
  'reference-doi': 'Identifiers', 'reference-age': 'Reference age', 'self-citation': 'Self-citation',
  'ref-missing': 'Citations and list', 'ref-uncited': 'Citations and list', 'ref-order': 'Citations and list', 'ref-numbering': 'Citations and list',
  'ref-ambiguous': 'Citations and list', 'ref-duplicate': 'Citations and list', 'ref-unmatched': 'Library', 'ref-doi': 'Library',
  'ref-unresolved': 'Registries', 'ref-wrong-id': 'Registries', 'ref-chimeric': 'Registries', 'ref-author': 'Registries', 'ref-year': 'Registries',
  'ref-details': 'Registries', 'ref-style': 'Reference style', 'title-page': 'Title page', 'ref-title': 'Registries', 'ref-retracted': 'Retractions', 'ref-corrected': 'Retractions' };
const ORDER = { error: 0, warn: 1, note: 2 };
let citeBusy = '';         // what the registry lookup is doing, while it runs

/**
 * The typed reference list (a manuscript cited from Word): its count, when the registries last answered, and the two actions, Check
 * identifiers (Crossref and PubMed, asked only now) and Propose fixes (filed in Proposals); its findings (`groups`) under it.
 */
function citeSection(cites, groups) {
  if (!cites?.list.typed) return '';
  const reg = doc().citationCheck?.registry || {};
  const keys = [...new Set(cites.list.entries.map(registryKey).filter(Boolean))];
  const dates = keys.map(k => reg[k]?.at).filter(Boolean).sort();
  const fixes = citationFixes(get(), cites, { style: refStyle() }).length;
  const message = citeBusy || (dates.length ? `Registries checked ${day(dates.at(-1))}` : 'Registries not checked');
  return `<section class="ms-refcheck" aria-labelledby="ms-refcheck-title">${uiBar({ kind: 'head', id: 'ms-refcheck-bar', label: 'Reference list', lead: { title: 'Reference list', level: 'h3', id: 'ms-refcheck-title' },
    status: { id: 'ms-refcheck-count', text: plural(cites.list.entries.length, 'entry', 'entries'), ch: 12 },
    actions: [{ id: 'ms-refcheck-verify', label: 'Check identifiers', icon: 'globe', disabled: !keys.length || !!citeBusy },
      { id: 'ms-refcheck-fix', label: 'Propose fixes', icon: 'proposals', disabled: !fixes || !!citeBusy }],
    overflow: [{ id: 'ms-refcheck-recheck', label: 'Check all identifiers again', disabled: !dates.length || !!citeBusy }] })}
    <p class="meta ms-refcheck-note" id="ms-refcheck-note">${esc(message)}</p>
    ${groups}</section>`;
}

/** A finding is a row; one that names a place in the text is a link to it, and the selected span is what the handler reads back (data-goto*). */
const issueRow = i => uiRow({ main: { wrap: true, html: i.blockId
  ? uiLink({ label: i.message, attrs: { 'data-goto': i.blockId, ...(i.at ? { 'data-goto-at': i.at } : {}), ...(i.text && i.at != null ? { 'data-goto-len': String(i.text).length } : {}) } })
  : esc(i.message) } });
export function checksPanel(issues, cites = null) {
  // One heading per group, worst first: five "structure" rows say less than one "Structure" group with five lines under it.
  const groupsOf = (list, open = false) => {
    const groups = new Map();
    for (const i of list) {
      const name = ISSUE_GROUP[i.kind] || i.kind;
      const g = groups.get(name) || { name, severity: i.severity, items: [] };
      if (ORDER[i.severity] < ORDER[g.severity]) g.severity = i.severity;
      g.items.push(i);
      groups.set(name, g);
    }
    return [...groups.values()].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]).map(g => `<details class="ms-igroup ms-check-disclosure s-${esc(g.severity)}"${open ? ' open' : ''}>
      <summary><span>${esc(g.name)}</span><span class="meta">${g.items.length}</span></summary><div class="ms-check-items">
      ${uiList({ label: g.name, rows: [...g.items].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]).map(issueRow) })}</div></details>`).join('');
  };
  const typed = !!cites?.list.typed;
  const ref = i => typed && i.kind.startsWith('ref-');
  const rest = issues.filter(i => !ref(i));
  return `${citeSection(cites, groupsOf(issues.filter(ref), MS.citeOpen))}
    ${rest.length ? groupsOf(rest) : issues.length ? '' : emptyState({ title: 'No issues', size: 'inline' })}`;
}

/** Asks Crossref and PubMed about the typed list's identifiers (only now, paced by lib/limiter.mjs) and keeps each answer with its date. */
async function checkIdentifiers(el, ctx, { force = false } = {}) {
  const s = get(), d = doc();
  const cites = checkCitations(d.blocks || [], { library: libraryRecords(s), citationCheck: d.citationCheck || {} });
  const entries = cites.list.entries.map(e => ({ ...e, rk: registryKey(e) })).filter(e => e.rk);
  if (!entries.length || citeBusy) return;
  const generation = projectGeneration();
  const say = text => { citeBusy = text; const m = el.querySelector('#ms-refcheck-note'); if (m) m.textContent = text; };
  say('Asking the registries');
  el.querySelectorAll('#ms-refcheck-verify, #ms-refcheck-fix').forEach(b => { b.disabled = true; });
  let r = null, error = '';
  try { r = await verifyIdentifiers(entries, { cache: d.citationCheck?.registry || {}, settings: settings(), force, onProgress: (k, n) => say(`Asking the registries, ${k} of ${n}`) }); }
  catch (err) { error = String(err?.message || err); }
  citeBusy = '';
  if (generation !== projectGeneration()) return;
  if (r && Object.keys(r.answers).length)
    update(st => { const cc = st.manuscript.citationCheck || {}; st.manuscript.citationCheck = { ...cc, registry: { ...(cc.registry || {}), ...r.answers } }; return st; });
  ctx.rerender(error ? `The lookup stopped: ${error}` : r.failed ? `${r.failed} ${r.failed === 1 ? 'lookup' : 'lookups'} failed; nothing was concluded from them` : r.asked ? 'Identifiers checked' : 'Every identifier was checked in the last 30 days');
}

const DRAWN_BY = { forest: 'Analysis', 'rob-traffic': 'Appraisal', 'rob-summary': 'Appraisal', prisma: 'Reporting', sof: 'Certainty', profile: 'Certainty', 'swim-table': 'Certainty', harvest: 'Certainty', output: 'Tables and figures', evidence: 'Extraction' };
function linkedList(blocks) {
  const n = { figure: 0, table: 0 }, rows = [];
  blocks.forEach((b, i) => {
    if (b.type !== 'figure' && b.type !== 'table') return;
    n[b.type]++;
    if (!b.app?.key) return;
    const label = `${b.type === 'figure' ? 'Figure' : 'Table'} ${n[b.type]}`;
    const cap = blocks[b.type === 'figure' ? i + 1 : i - 1];
    const title = b.type === 'figure' ? b.name : String(cap?.styleId === 'Caption' ? cap.text : '').replace(/^Table \{\{seq:Table\}\}\.\s*/, '');
    rows.push(uiRow({ attrs: { 'data-linked': b.id }, main: { html: uiLink({ label: `${label}: ${title || 'Untitled'}`, attrs: { 'data-goto': b.id } }), detail: [esc(`Drawn by ${DRAWN_BY[b.app.key.split(':')[0]] || 'the app'}`)] } }));
  });
  return rows.length ? `${uiBar({ kind: 'head', label: 'In the text', id: 'ms-linked-bar', lead: { title: 'In the text', level: 'h3' }, status: { id: 'ms-linked-count', text: String(rows.length), ch: 4 } })}${uiList({ id: 'ms-linked', label: 'Tables and figures in the text', rows })}` : '';
}
export function assetsPanel(d) {
  const assets = d.assets || [];
  const head = uiBar({ kind: 'head', label: 'Files', id: 'ms-assets-bar', status: { id: 'ms-assets-count', text: plural(assets.length, 'file'), ch: 12 },
    actions: [{ id: 'ms-add-file', label: 'Add file', icon: 'plus', menu: true }] });
  return `${linkedList(d.blocks || [])}${head}
    ${assets.length ? assets.map(a => `<div class="ms-asset" data-asset="${esc(a.id)}">
      ${uiBar({ kind: 'head', label: assetLabel(a, assets), id: `ms-asset-${a.id}`, density: 'dense', lead: { title: assetLabel(a, assets), level: 'p' }, message: { text: a.name },
        actions: [{ id: `ms-asset-ins-${a.id}`, label: 'Insert reference', icon: 'link', role: 'quiet', attrs: { 'data-asset-ins': a.id } }, { id: `ms-asset-open-${a.id}`, label: 'Open', icon: 'open', role: 'quiet', attrs: { 'data-asset-open': a.id } }],
        overflow: [{ id: `ms-asset-del-${a.id}`, label: 'Remove', danger: true, attrs: { 'data-asset-del': a.id } }] })}
      ${/^image\//.test(a.type) ? `<img class="ms-asset-img" data-asset-img="${esc(a.id)}" alt="">` : ''}
      ${/\.csv$/i.test(a.name) ? `<div class="ms-grid" data-asset-grid="${esc(a.id)}"></div>` : ''}
      <input class="ms-asset-cap" data-asset-cap="${esc(a.id)}" value="${esc(a.caption || '')}" placeholder="Caption" aria-label="Caption for ${esc(a.name || assetLabel(a, assets))}" spellcheck="true">
    </div>`).join('')
    : ''}`;
}

/** Review: a bounded model pass on the focused paragraph, shown as a diff. */
export let review = null;   // { blockId, hash, original, revised }
let reviewInstructions = '', reviewProject = null;
const DRAFT_SECTIONS = ['Methods', 'Results', 'Discussion', 'Abstract'];
let draftName = 'Methods';   // the section the Draft action writes
export function reviewPanel() {
  const sectionDraft = doc().pendingDraft || null;
  const project = projects().current;
  if (reviewProject !== project) { reviewInstructions = ''; review = null; reviewProject = project; }
  const cfg = modelFor('write');
  const ready = Boolean(cfg?.provider && cfg?.model);
  const off = ready ? {} : { disabled: true };
  return `<div class="ms-review">
    <label class="ms-review-instructions"><span>Revision or draft instructions</span>
      <textarea id="rv-instructions" rows="3" maxlength="1200" spellcheck="true">${esc(reviewInstructions)}</textarea></label>
    ${uiBar({ kind: 'foot', label: 'Review actions', id: 'ms-review-bar',
      actions: [{ picker: true, id: 'rv-section', label: 'Section to draft', value: draftName, keep: true, options: DRAFT_SECTIONS.map(x => [x, x]), attrs: off },
        { id: 'rv-draft', label: 'Draft', icon: 'file-plus', keep: true, disabled: !ready },
        { id: 'rv-language', label: 'Revise paragraph', icon: 'draft', role: 'primary', disabled: !ready }] })}
    <div class="note" id="rv-note"></div>
    ${sectionDraft ? proposalBox({ id: 'rv-section-proposal', title: `${sectionDraft.name} draft`,
      meta: sectionDraft.model, accept: 'Insert', body: esc(sectionDraft.text) }) : ''}
    ${review ? `<div class="ms-diff" id="rv-diff">${diffWords(review.original, review.revised).map(w =>
        w.same != null ? esc(w.same) : w.del != null ? `<del>${esc(w.del)}</del>` : `<ins>${esc(w.ins)}</ins>`).join('')}</div>
      ${uiBar({ kind: 'foot', label: 'Revision', id: 'ms-revision-bar', actions: [{ id: 'rv-reject', label: 'Reject', icon: 'close' }, { id: 'rv-accept', label: 'Accept', icon: 'check', role: 'primary' }] })}` : ''}
  </div>`;
}

/** What the submission tools (views/manuscript-submission.mjs) may do to the document: one undoable step each. */
export const submissionApi = (el, ctx) => ({ blocks: blocksOf, commit: (mutate, sel) => commitDoc(ctx, mutate, sel), rerender: msg => ctx.rerender(msg), status: msg => ctx.rerender(msg), go: k => ctx.go(k) });

/**
 * Wires whatever of the tools `el` holds: a section's body in the inspector (each section calls this on its own), or one a search or a
 * page change has just drawn again. The document is `mounted`, never `el`.
 */
export function wireTool(el, ctx, deps) {
  const { library, resultList } = deps;
  wireSubmission(el, submissionApi(el, ctx));
  // --- the typed reference list: registry lookups only on this click; fixes are proposals
  el.querySelector('#ms-refcheck-verify')?.addEventListener('click', () => checkIdentifiers(el, ctx));
  el.querySelector('#ms-refcheck-recheck')?.addEventListener('click', () => checkIdentifiers(el, ctx, { force: true }));
  el.querySelector('#ms-refcheck-fix')?.addEventListener('click', () => {
    const filed = proposeCitationFixes(get(), { style: refStyle(), library: libraryRecords(get()) });
    ctx.rerender(filed ? `${plural(filed, 'fix', 'fixes')} in Proposals` : 'No fixes to propose');
    if (filed) ctx.openProposals?.();
  });
  // --- supplements
  const addAsset = kind => {
    const generation = projectGeneration(), owner = recoveryOwner();
    const i = document.createElement('input');
    i.type = 'file'; i.accept = kind.includes('table') ? '.csv,.xlsx,.xls,.docx,.pdf' : 'image/*,.pdf,.svg';
    i.onchange = async () => {
      const f = i.files[0]; if (!f) return;
      const id = `as${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const fileHash = await putFile(`asset-${id}`, f, { owner });
      if (generation !== projectGeneration()) { ctx.rerender('The project changed; the supplement was not added.'); return; }
      update(s => { s.manuscript.assets = [...(s.manuscript.assets || []), { id, kind, name: f.name, type: f.type, size: f.size, caption: '', fileHash, assetRef: `sha256:${fileHash}` }]; return s; });
      ctx.rerender();
    };
    i.click();
  };
  el.querySelector('#ms-add-file')?.addEventListener('click', e => showMenu(e.currentTarget, ASSET_KINDS.map(([kind, label]) => ({ label: ({'supp-figure':'Supplementary figure','supp-table':'Supplementary table'})[kind] || label, run: () => addAsset(kind) }))));
  el.querySelectorAll('[data-asset-img]').forEach(async img => {
    const blob = await getFile(`asset-${img.dataset.assetImg}`).catch(() => null);
    if (!blob || !img.isConnected) return;
    const url = URL.createObjectURL(blob);
    img.onload = img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  });
  // A CSV supplement is a table: shown as a grid, edited in place, saved back
  // as CSV so the file in the bundle is the table that was edited.
  el.querySelectorAll('[data-asset-grid]').forEach(async host => {
    const id = host.dataset.assetGrid;
    // the project this grid edits: projectEpoch, not projectGeneration, which a read again of the same project also moves (an edit made
    // after another window's save was dropped with "Saving…" left showing; the Notes loss, 30 Nov 2026)
    const generation = projectEpoch(), owner = recoveryOwner();
    const blob = await getFile(`asset-${id}`).catch(() => null);
    if (!blob) return;
    const { rows, ...format } = parseDelimited(new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blob.arrayBuffer()));
    if (!host.isConnected) return;
    if (!rows.length) rows.push(['']);
    const rowSize = 25, colSize = 12;
    let rowPage = 1, colPage = 1, timer = 0, revision = 0, saveState = '';
    let columns = rows.reduce((n, r) => Math.max(n, r.length), 1);
    const notice = text => {
      saveState = text;
      const status = host.querySelector('#' + CSS.escape(grid + '-save'));
      if (status) { status.textContent = text; status.title = text; }
    };
    const save = async () => {
      clearTimeout(timer); timer = 0;
      if (generation !== projectEpoch()) { notice('Not saved: another project is open'); return; }
      const saving = revision;
      try {
        await putFile(`asset-${id}`, new Blob([writeDelimited(rows, format)], { type: 'text/csv' }), { owner });
        if (saving === revision) notice('Saved');
      } catch (error) { if (saving === revision) notice(`Save failed: ${error.message || error}`); }
    };
    const changed = () => { revision++; notice('Saving…'); clearTimeout(timer); timer = setTimeout(save, 600); };
    const grid = `ms-grid-${id}`;
    const draw = () => {
      const shown = pageOf(rows, rowPage, rowSize), startRow = (shown.page - 1) * rowSize;
      const startCol = (colPage - 1) * colSize, endCol = Math.min(columns, startCol + colSize);
      const table = `<table class="ms-csv">${shown.items.map((r, i) => `<tr>${Array.from({ length: endCol - startCol }, (_, j) => {
        const ri = startRow + i, ci = startCol + j;
        return `<td contenteditable="true" aria-label="Row ${ri + 1}, column ${ci + 1}" data-r="${ri}" data-c="${ci}">${esc(r[ci] || '')}</td>`;
      }).join('')}</tr>`).join('')}</table>`;
      const rowPager = pager({ id: grid+'-rows', ...shown, total: rows.length, size: rowSize, label: 'rows' });
      const colPager = pager({ id: grid+'-cols', page: colPage, pages: Math.ceil(columns / colSize), total: columns, size: colSize, label: 'columns' });
      host.innerHTML = `${pagedTable({ label: 'CSV supplement', html: table, pager: rowPager + colPager, cue: false })}
        ${uiBar({ kind: 'tools', label: 'Edit table', id: `ms-grid-bar-${id}`, density: 'dense', message: { id: grid+'-save', text: saveState },
          actions: [{ id: `ms-grid-row-${id}`, label: 'Add row', attrs: { 'data-grid-row': true } }, { id: `ms-grid-col-${id}`, label: 'Add column', attrs: { 'data-grid-col': true } }] })}`;
      wirePager(host, grid+'-rows', page => { rowPage = page; draw(); });
      wirePager(host, grid+'-cols', page => { colPage = page; draw(); });
      host.oninput = event => {
        const td = event.target.closest('td[data-r]');
        if (!td) return;
        const r = rows[Number(td.dataset.r)], ci = Number(td.dataset.c);
        while (r.length <= ci) r.push('');
        r[ci] = td.textContent; changed();
      };
      host.querySelector('[data-grid-row]').onclick = () => { rows.push(Array(columns).fill('')); rowPage = Math.ceil(rows.length / rowSize); changed(); draw(); };
      host.querySelector('[data-grid-col]').onclick = () => {
        columns++; for (const r of rows) while (r.length < columns) r.push('');
        colPage = Math.ceil(columns / colSize); changed(); draw();
      };
    };
    draw();
  });
  el.querySelectorAll('[data-asset-cap]').forEach(inp => inp.oninput = () =>
    update(s => { const a = (s.manuscript.assets || []).find(x => x.id === inp.dataset.assetCap); if (a) a.caption = inp.value; return s; }));
  el.querySelectorAll('[data-asset-open]').forEach(b => b.onclick = async () => {
    const blob = await getFile(`asset-${b.dataset.assetOpen}`).catch(() => null);
    if (!blob) return;
    saveFile(blob, (doc().assets || []).find(x => x.id === b.dataset.assetOpen)?.name || 'file');
  });
  // removed at once and offered back (lib/undo-removal.mjs, plan W13): its file stays in app storage, as a replaced manuscript's figures do,
  // so Undo, in the toast or Edit › Undo, brings the supplement back whole
  el.querySelectorAll('[data-asset-del]').forEach(b => b.onclick = async () => {
    const id = b.dataset.assetDel, name = (doc().assets || []).find(x => x.id === id)?.name || 'the supplement';
    await removeWithUndo(`Removed ${name}`, () => update(s => { s.manuscript.assets = (s.manuscript.assets || []).filter(x => x.id !== id); return s; }), () => ctx.rerender());
    ctx.rerender();
  });
  el.querySelectorAll('[data-asset-ins]').forEach(b => b.onclick = () => {
    const a = (doc().assets || []).find(x => x.id === b.dataset.assetIns);
    if (!a) return;
    if (insertAtCaret(`{{${a.kind.includes('table') ? 'tab' : 'fig'}:${a.id}}}`)) ctx.rerender();
  });

  // --- review
  el.querySelector('#rv-instructions')?.addEventListener('input', e => { reviewInstructions = e.target.value; });
  const sectionPicker = el.querySelector('#rv-section');
  if (sectionPicker) {
    const chooseSection = name => { draftName = name; setPicker(sectionPicker, name); };
    sectionPicker.onclick = () => showMenu(sectionPicker, DRAFT_SECTIONS.map(x => ({ label: x, checked: x === draftName, run: () => chooseSection(x) })));
    sectionPicker.addEventListener('ui-pick', e => chooseSection(e.detail.value));
  }
  // A section drafted from the project's facts, inserted after its heading
  // (or at the end), for editing. The facts are the project context plus
  // what the section needs: the protocol, the searches, the pooled result.
  el.querySelector('#rv-draft')?.addEventListener('click', async () => {
    const name = draftName; const b = el.querySelector('#rv-draft'); b.disabled = true;
    const instructions = reviewInstructions.trim();
    const project = projects().current;
    const s2 = get(); const a = s2.analysis; const f = x => Number(x).toFixed(2);
    const facts = [projectContext(s2),
      `Protocol: ${JSON.stringify({ title: s2.protocol?.title, ...(s2.protocol?.pico || {}), criteria: (s2.protocol?.criteria || []).map(c => `${c.stage}: ${c.text}`) })}`,
      `Searches: ${(s2.searches || []).map(r => `${r.source || 'PubMed'} "${r.query}" ${r.at ? r.at.slice(0, 10) : ''} → ${r.total ?? '?'}`).join('; ') || 'none recorded'}`,
      a ? `Pooled ${a.measure} (${a.method}, k = ${a.k}): ${f(a.estimate)} [${f(a.lo)}, ${f(a.hi)}]; I² ${Number(a.i2).toFixed(1)}%` : 'No pooled analysis',
      `PRISMA counts: ${JSON.stringify(prismaData(s2))}`].join('\n');
    try {
      const text = await draftSection(name, facts, modelFor('write'), { instructions });
      if (projects().current !== project) return;
      update(st => { st.manuscript.pendingDraft = { name, text, model: modelFor('write').model }; return st; });
      ctx.rerender();
    } catch (err) { el.querySelector('#rv-note').textContent = err.message.slice(0, 100); b.disabled = false; }
  });
  el.querySelector('#rv-section-proposal [data-accept]')?.addEventListener('click', () => {
    const draft = doc().pendingDraft; if (!draft) return;
    update(st => {
      const blocks = st.manuscript.blocks;
      const at = blocks.findIndex(x => x.type === 'h2' && x.text.trim().toLowerCase() === draft.name.toLowerCase());
      let end = at < 0 ? blocks.length : at + 1;
      while (end < blocks.length && !/^h[12]$/.test(blocks[end].type)) end++;
      if (at < 0) blocks.splice(end, 0, blankBlock('h2', draft.name), blankBlock('p', draft.text));
      else blocks.splice(end, 0, blankBlock('p', draft.text));
      delete st.manuscript.pendingDraft;
      return st;
    });
    ctx.rerender();
  });
  el.querySelector('#rv-section-proposal [data-discard]')?.addEventListener('click', () => {
    update(st => { delete st.manuscript.pendingDraft; return st; });
    ctx.rerender();
  });
  el.querySelector('#rv-language')?.addEventListener('click', async () => {
    const box = MS.mounted?.querySelector('.mb-edit.on') || MS.mounted?.querySelector('.mb-edit');
    const note = el.querySelector('#rv-note');
    if (!box) { note.textContent = 'Choose a paragraph'; return; }
    const b = blocksOf().find(x => x.id === box.dataset.b);
    if (!b || !b.text.trim()) { note.textContent = 'Choose a paragraph with text'; return; }
    const btn = el.querySelector('#rv-language'); btn.disabled = true;
    const instructions = reviewInstructions.trim();
    const project = projects().current;
    note.textContent = `~${Math.ceil((b.text.length + instructions.length) / 4) + 120} tokens`;
    try {
      const revised = await reviseParagraph(b.text, modelFor('write'), { instructions });
      if (projects().current !== project) return;
      review = { blockId: b.id, hash: hashText(b.text), original: b.text, revised };
      ctx.rerender();
    } catch (err) { note.textContent = err.message.slice(0, 120); btn.disabled = false; }
  });
  el.querySelector('#rv-accept')?.addEventListener('click', () => {
    // J5: the suggestion was made against a hash; text that has since changed
    // is not edited blind.
    const b = blocksOf().find(x => x.id === review?.blockId);
    if (!b || hashText(b.text) !== review.hash) { el.querySelector('#rv-note').textContent = 'The paragraph changed since; revise again'; review = null; ctx.rerender(); return; }
    update(s => { const x = s.manuscript.blocks.find(y => y.id === review.blockId); if (x) { x.text = review.revised; x.runs = [{ t: review.revised }]; } return s; });
    review = null; ctx.rerender();
  });
  el.querySelector('#rv-reject')?.addEventListener('click', () => { review = null; ctx.rerender(); });

  el.querySelectorAll('[data-ms-section]').forEach(b => b.onclick = () => {
    MS.sectionPick = b.dataset.msSection;
    ctx.rerender();
    const box = MS.mounted?.querySelector(`.mb-edit[data-b="${CSS.escape(MS.sectionPick)}"]`);
    box?.scrollIntoView({ block: 'center' });
  });
  el.querySelectorAll('[data-ms-section-toggle]').forEach(b => b.onclick = () => {
    const id = b.dataset.msSectionToggle;
    if (sectionCollapsed.has(id)) sectionCollapsed.delete(id); else sectionCollapsed.add(id);
    const collapsed = sectionCollapsed.has(id);
    b.setAttribute('aria-expanded', String(!collapsed));
    b.innerHTML = icon(collapsed ? 'chevron-right' : 'chevron-down');
    document.getElementById(b.getAttribute('aria-controls')).hidden = collapsed;
  });
  el.querySelectorAll('[data-ms-prop]').forEach(control => control.onchange = () => {
    const id = MS.sectionPick, key = control.dataset.msProp;
    update(s => {
      const b = s.manuscript.blocks.find(x => x.id === id);
      if (!b) return s;
      b.props = { ...(b.props || {}) };
      if (key === 'pageBreakBefore') b.props[key] = control.checked;
      else if (key === 'before' || key === 'after') b.props[key] = Math.max(0, Math.min(144, Number(control.value) || 0));
      else if (control.value) b.props[key] = control.value;
      else delete b.props[key];
      return s;
    });
    ctx.rerender();
  });

  // A row picks a reference; the bar inserts every picked one as one mark. A redraw gives the focus back to the control that had it.
  const redrawInsert = (focus = null) => {
    const body = el.querySelector('#ms-insert-body');
    if (!body) return;
    body.innerHTML = referencesBody(library);
    wireTool(el, ctx, deps);
    if (focus) body.querySelector(focus)?.focus({ preventScroll: true });
  };
  // The results are the next section's: drawn again where they are, with the count in the section's head.
  const redrawResults = () => {
    const body = document.getElementById('ms-results-body');
    if (!body) return;
    body.innerHTML = resultsBody(resultList);
    const meta = body.closest('.insp-sec')?.querySelector('.insp-head .meta');
    if (meta) meta.textContent = resultsMeta(resultList);
    wireTool(body.closest('.insp-body') || body, ctx, deps);
  };
  // A search redraws what is under it and the results, so the field keeps its focus and its caret.
  const filter = el.querySelector('#ms-pick');
  if (filter) {
    filter.oninput = () => {
      MS.pick = filter.value; refPage = 1; resultPages.clear();
      redrawInsert(); redrawResults();
    };
  }
  el.querySelectorAll('[data-result-branch]').forEach(d => d.ontoggle = () => {
    if (!d.isConnected) return;
    const key = d.dataset.resultBranch;
    if (d.open) {
      resultOpen.add(key);
      // Expand only the requested category at each level, preserving its ancestors.
      [...d.parentElement.children].filter(sibling => sibling !== d && sibling.matches('details[data-result-branch]')).forEach(sibling => {
        sibling.open = false; resultOpen.delete(sibling.dataset.resultBranch);
      });
    } else resultOpen.delete(key);
  });
  resultPagers.forEach((path, id) => wirePager(el, id, p => { resultPages.set(path, p); redrawResults(); }));
  // The whole row cites its reference at the caret (its button is the keyboard's way in); with Command, Control or Shift it is
  // picked, to cite several as one mark. Pressing a row or its More leaves the caret in the page.
  el.querySelectorAll('[data-cite-row],[data-ref-menu],#cite-insert,#cite-clear,[data-ins-res]').forEach(b => b.onmousedown = e => e.preventDefault());
  const citeRow = (row, e, keyboard) => {
    const k = row.dataset.citeRow;
    if (e.metaKey || e.ctrlKey || e.shiftKey || MS.chosen.size) {
      if (MS.chosen.has(k)) MS.chosen.delete(k); else MS.chosen.add(k);
      redrawInsert(keyboard ? `[data-cite-row="${CSS.escape(k)}"]` : null); return;
    }
    // Through the editing commands, so it can be undone and is tracked when changes are.
    if (MS.mounted) insertText(MS.mounted, ctx, citeToken(k), null, true);
  };
  el.querySelectorAll('[data-cite-row]').forEach(row => {
    row.onclick = e => { if (!e.target.closest('[data-ref-menu]')) citeRow(row, e, false); };
    row.onkeydown = e => { if (e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); citeRow(row, e, true); } };
  });
  el.querySelectorAll('[data-ref-menu]').forEach(b => b.onclick = () => showMenu(b, [
    { label: 'Preview', icon: 'file', run: () => ctx.openDocument(b.dataset.refMenu) },
    { label: 'Edit reference', icon: 'manuscript', run: () => editReference(b.dataset.refMenu, ctx) }], { align: 'end', minWidth: 170 }));
  // Sort is a picker: its menu from the head, and the folded form's entry (the engine sends ui-pick).
  if (MS.revealKey) {
    const row = el.querySelector(`[data-cite-row="${CSS.escape(MS.revealKey)}"]`);
    MS.revealKey = null;
    if (row) { row.scrollIntoView({ block: 'nearest' }); row.focus({ preventScroll: true }); }
  }
  const sortBtn = el.querySelector('#ms-ref-sort');
  if (sortBtn) {
    const setOrder = id => { if (!REF_ORDERS.some(o => o[0] === id)) return; refOrder = id; refPage = 1; redrawInsert('#ms-ref-sort'); };
    sortBtn.onclick = () => showMenu(sortBtn, REF_ORDERS.map(([id, label]) => ({ label, checked: id === refOrder, run: () => setOrder(id) })), { align: 'end' });
    sortBtn.addEventListener('ui-pick', e => setOrder(e.detail.value));
  }
  wirePager(el, 'ms-ref-pager', p => { refPage = p; redrawInsert(); });
  const clearBtn = el.querySelector('#cite-clear');
  if (clearBtn) clearBtn.onclick = () => { MS.chosen.clear(); redrawInsert(); };
  const insBtn = el.querySelector('#cite-insert');
  if (insBtn) {
    insBtn.onmousedown = e => e.preventDefault();   // keep the caret in the page
    insBtn.onclick = () => {
      const keys = library.filter(p => MS.chosen.has(p.key)).map(p => p.key);
      if (!keys.length) return;
      MS.chosen.clear();
      if (MS.mounted) insertText(MS.mounted, ctx, keys.map(k => citeToken(k)).join(''), null, true);
    };
  }

  // Inserting a result also records the value it was inserted at, which is what
  // makes a later change detectable (plan J7).
  const insertResult = b => {
    const key = b.dataset.insRes;
    const r = resultList.find(x => x.key === key);
    if (!insertAtCaret(resultToken(key))) return;
    update(s => {
      s.manuscript.snapshot = { ...(s.manuscript.snapshot || {}), [key]: r?.text };
      return s;
    });
    ctx.rerender();
  };
  el.querySelectorAll('[data-ins-res]').forEach(b => {
    b.onclick = () => insertResult(b);
    b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); insertResult(b); } };
  });

  // A finding lands on its place: the citation marker it names is selected, an entry of the list starts at its first word.
  el.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => {
    const box = MS.mounted?.querySelector(`.mb-edit[data-b="${CSS.escape(b.dataset.goto)}"]`);
    if (!box) return;
    const at = Number(b.dataset.gotoAt) || 0, len = Number(b.dataset.gotoLen) || 0;
    restoreTextSelection(MS.mounted.querySelector('#page'), { start: { id: b.dataset.goto, at }, end: { id: b.dataset.goto, at: at + len } });
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });

}
