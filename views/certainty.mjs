// Certainty: GRADE ratings per outcome, and the Summary of Findings table they
// produce (plan H5).
//
// The reviewer rates each domain. The certainty level follows from GRADE's own
// arithmetic, shown beside the ratings that produced it so it is never a number
// out of nowhere, and can be overridden with a stated reason.
import { copyText } from '../lib/clipboard.mjs';
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { saveProjectExport } from '../lib/save-project-export.mjs';
import { summaryOfFindings, toMarkdown as sofMarkdown, gradeTable, gradeTableMarkdown, gradeCounts, effectText, countsWords } from '../lib/sof.mjs';
import { store$get as get, store$update as update } from "../boot.mjs";
import { explanationText, downgrades, DESIGNS, DOWNGRADE, DOWNGRADE_RATINGS, UPGRADE, UPGRADE_RATINGS, certainty, reasons, blankOutcome, LEVELS } from '../lib/grade.mjs';
import { downloadCsv, wireDownload } from '../lib/figure.mjs';
import { lib_dialog$ask as ask, lib_dialog$formDialog as formDialog } from "../boot.mjs";
import { gradeProposals, applyProposals, DEFAULT_RULES } from '../lib/grade-propose.mjs';
import { importGrade } from '../lib/grade-import.mjs';
import { lib_shell_notice$showShellNotice as showShellNotice } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$inspectorActions as inspectorActions } from "../boot.mjs";
import { dataTable, wireDataTable } from '../lib/data-table.mjs';
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { unchecked, checkedStamp } from '../lib/progress.mjs';
import { linkedOutcome, pooledSummary, absoluteLabels, parseRisk, parseEffect, absoluteEffect, ABSOLUTE_MEASURES, publicationBiasFacts, toRate, rateAnalysed } from '../lib/grade-link.mjs';
import { lib_outcomes$analysisOf as analysisOf, lib_outcomes$outcomes as outcomes2 } from "../boot.mjs";
import { lib_effect_measures$measureOf as measureOf } from "../boot.mjs";
import { suggestionsFor } from '../lib/evidence-profile.mjs';
import { PROFILE, SWIM, isExtra, extraFocus, renderProfile, profileInspect, profilePage, renderSwim, swimInspect, swimPageSpec } from './certainty-extra.mjs';
import { IMPORTANCE } from '../lib/grade-profile.mjs';
import { ensureLinked, nameAt, linkPlace, outcomeNamed, setUpOutcome, usesOf, outcomeLinkIssues } from '../lib/outcome-links.mjs';
import { appraisalFacts } from '../lib/grade-appraisal.mjs';
import { lib_screen$studies as studies } from "../boot.mjs";
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';
import { lib_dates$plural as plural } from "../boot.mjs";

export const meta = { title: 'Certainty', icon: 'certainty' };

const outcomes = () => get().grade || [];
export const count = (...a) => REGISTRY.certainty.count(...a);
export function assistContext() {
  const s = get(); const os = outcomes();
  return `Certainty: outcomes ${os.map(o => typeof o === 'string' ? o : o.name || o.label || o.id).join(', ') || 'none'}; ratings recorded: ${Object.keys(s.certainty || {}).length}`;
}

// ---- list · detail · inspector ----------------------------------------------
// The items are the outcomes. The detail is the selected outcome's GRADE
// assessment and its Summary-of-findings entry; the table across all outcomes
// is what the exports in the inspector produce.
let pick = null;
const current = () => outcomes().find(x => x.id === pick) || null;

// A list of reasons starts with a capital, as every line of the app does (owner, 2026-10-24: "we don't like lower cases").
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
/** The outcome the person is rating: its design, certainty and downgrades. */
export function focus() {
  if (isExtra(pick)) return extraFocus(pick);
  const o = current();
  if (!o) return null;
  const c = certainty(o);
  return { kind: 'outcome', label: o.name || 'Unnamed outcome', outcomeId: o.id,
    detail: [DESIGNS.find(d => d.id === o.design)?.label, `certainty ${c.final}`,
      reasons(o).length ? `downgraded for ${reasons(o).join(', ')}` : 'no downgrades'].filter(Boolean).join('; ') };
}


export function select(id) { pick = id; }
export function selected() { return pick; }

/** The inspector's Details: the Summary of findings across outcomes, and its exports. */
export function inspect(ctx) {
  if (pick === PROFILE) return profileInspect(ctx);
  if (pick === SWIM) return swimInspect(ctx);
  const all = outcomes(), o = current();
  const secs = [];
  if (o) { const f = outcomeForm(o, ctx); secs.push({ title: o.name || 'Unnamed outcome', html: f.html, wire: f.wire }); }
  // names that could be two outcomes, and two rows rating one: listed for the person, never merged (lib/outcome-links.mjs)
  const issues = outcomeLinkIssues(get());
  if (issues.length) secs.push({ title: 'Outcome links', meta: `${issues.length}`, html: issues.map(x => `<p class="meta">${esc(x.text)}</p>`).join('') });
  secs.push({ title: 'Summary of findings', meta: `${plural(all.length, 'outcome')}`,
    html: `<dl class="props">${all.map(x => `<dt>${esc(x.name || '—')}</dt><dd>${esc([x.effect, certainty(x).final].filter(Boolean).join('; '))}</dd>`).join('')}</dl>
      ${inspectorActions({ id: 'sof-acts', label: 'Summary actions', actions: [
        { id: 'sof-copy', label: 'Copy', icon: 'copy', menu: true, attrs: { 'data-sof': 'md' } },
        { id: 'sof-download', label: 'Download', icon: 'download', menu: true, disabled: !all.length, attrs: { 'data-sof': 'download' } }],
        overflow: [{ id: 'sof-insert', label: 'Insert in manuscript', disabled: !all.length }] })}`,
    wire: el => {
      // two layouts of the same rows: the handbook's summary of findings, and the GRADE table as a journal prints it (bold judgement, explanation under it)
      wireDownload(el.querySelector('[data-sof="md"]'), [{ label: 'Summary of findings', icon: 'copy', run: () => sofCopy(ctx) }, { label: 'GRADE table', icon: 'copy', run: () => gradeCopy(ctx) }]);
      // linked: the manuscript redraws the table when the ratings change (views/paper-place.mjs)
      el.querySelector('#sof-insert')?.addEventListener('click', async () => {
        try { ctx?.rerender?.(`Inserted at the end of the manuscript as ${await (await import('./paper-place.mjs')).insertInManuscript('sof')}`); }
        catch (err) { ctx?.rerender?.(err.message); }
      });
      wireDownload(el.querySelector('[data-sof="download"]'), [{ label: 'CSV', icon: 'table', run: sofCsv }, { label: 'Word', icon: 'file', run: sofDocx }, { label: 'Word, GRADE table', icon: 'file', run: gradeDocx }]);
    } });
  return secs;
}

async function sofCopy(ctx) {
  if (!await copyText(sofMarkdown(summaryOfFindings(get())))) ctx?.say?.('Could not copy');
}
async function sofDocx() {
  await saveProjectExport(get(), 'summary-of-findings', 'summary-of-findings.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
async function gradeCopy(ctx) {
  if (!await copyText(gradeTableMarkdown(gradeTable(get())))) ctx?.say?.('Could not copy');
}
async function gradeDocx() {
  await saveProjectExport(get(), 'grade-table', 'grade-table.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
function sofCsv() {
  const rows = [['Outcome', 'Participants (studies)', 'Relative effect',
                 'Risk with comparator', 'Risk with intervention', 'Certainty', 'Reasons', 'Comment']];
  for (const o of outcomes()) {
    const c = certainty(o);
    rows.push([o.name, participants(o), o.effect, o.comparatorRisk || '', o.absolute, c.final,
      cap(c.overridden ? o.overrideReason : reasons(o).join('; ')), o.comment]);
  }
  downloadCsv(rows, 'summary-of-findings.csv');
}

/**
 * The page's head is the title bar (lib/topbar.mjs): the outcome being rated is its title, the certainty it comes to is beside it, and
 * Remove outcome is in More; the evidence profile and synthesis without meta-analysis declare their own.
 */
/** The file chooser for a GRADE file; `then` gets the file, nothing happens when the window is dismissed. */
function pickJson(then) {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = '.json'; i.hidden = true;
  document.body.append(i);
  i.onchange = () => { const f = i.files?.[0]; i.remove(); if (f) then(f); };
  i.oncancel = () => i.remove();
  i.click();
}

export function page(rerender) {
  const back = { label: 'Back to Certainty', run: () => { pick = null; rerender(); } };
  if (pick === PROFILE) return { ...profilePage(rerender), back };
  if (pick === SWIM) return { ...swimPageSpec(), back };
  const o = current();
  // the two reports across outcomes were the list's second group; with the outcomes a table, they open from More
  const reports = [{ id: 'cert-profile', label: 'Evidence profile', run: () => { pick = PROFILE; rerender(); } },
    { id: 'cert-swim', label: 'Synthesis without meta-analysis', run: () => { pick = SWIM; rerender(); } }];
  const add = { id: 'cert-add', label: 'Add outcome', icon: 'plus', run: () => addOutcome(rerender) };
  // GRADE kept in a file beside the app (a review's grade.json; lib/grade-import.mjs): read into rows, a row of the same name replaced.
  const importItem = { id: 'cert-import', label: 'Import from a file…', run: () => pickJson(async file => {
    let doc; try { doc = JSON.parse(await file.text()); } catch { showShellNotice({ id: 'cert-import', text: `${file.name} is not a JSON file` }); return; }
    let r = { added: 0, replaced: 0 };
    update(st => { r = importGrade(st, doc); return st; });
    showShellNotice({ id: 'cert-import', text: r.added + r.replaced ? `${file.name}: ${plural(r.added, 'outcome')} added, ${r.replaced} replaced` : `${file.name} holds no outcome the page can read` });
    rerender();
  }) };
  // ratings proposed by two stated rules from the linked results (lib/grade-propose.mjs, as lykos-grade propose): a person's rating is kept,
  // each footnote is marked as drafted by rule until it is checked, and the whole fill can be undone
  const proposeItem = { id: 'cert-propose', label: 'Propose ratings…', run: async () => {
    const field = (name, label, value) => formField(label, `<input name="${name}" type="text" inputmode="decimal" value="${esc(value)}" required>`);
    const v = await formDialog({ id: 'cert-propose', title: 'Propose ratings', tier: 'S', confirm: 'Propose',
      body: `${field('i2', 'Serious inconsistency from I² (%)', DEFAULT_RULES.i2Serious)}${field('events', 'Imprecise below this many events', DEFAULT_RULES.minEvents)}` });
    if (!v) return;
    const n = x => Number(String(x).replace(',', '.'));
    const rules = { ...(Number.isFinite(n(v.i2)) ? { i2Serious: n(v.i2) } : {}), ...(Number.isFinite(n(v.events)) ? { minEvents: n(v.events) } : {}) };
    const { ops, rows } = gradeProposals(get(), { rules });
    const set = ops.filter(op => op.path.length === 2 || op.path[2] === 'ratings').length;
    if (!ops.length) { showShellNotice({ id: 'cert-propose', text: rows.length ? 'Every domain that could be proposed is rated already' : 'No outcome has a pooled result to rate' }); return; }
    const point = undoPoint();
    update(st => applyProposals(st, ops));
    rerender();
    offerUndo(point, `Proposed ratings for ${plural(rows.length, 'outcome')} (${plural(set, 'change')})`, () => rerender());
  } };
  if (!o) return { title: 'Certainty', actions: [add], overflow: [...reports, proposeItem, importItem] };
  return { title: 'Certainty', actions: [add],
    overflow: [...reports, proposeItem, importItem, { id: 'cert-del', label: 'Remove outcome', danger: true, run: async () => {
      const point = undoPoint(), all = outcomes(), i = all.findIndex(x => x.id === o.id);
      pick = (all[i + 1] || all[i - 1] || null)?.id || null;
      update(st => { st.grade = (st.grade || []).filter(x => x.id !== o.id); return st; });
      rerender();
      offerUndo(point, `Removed ${o.name || 'the outcome'}`, () => { pick = o.id; rerender(); });
    } }] };
}

export function render(el, ctx) {
  ensureLinked(get, update);   // GRADE rows and SWiM domains named before outcomes had one id take the id of their outcome
  if (pick === PROFILE) return renderProfile(el, ctx);
  if (pick === SWIM) return renderSwim(el, ctx);
  if (!outcomes().length) {
    // the outcomes the analyses pooled can be rated from here, not only from the evidence profile (lib/grade-link.mjs rateAnalysed)
    const n = outcomes().length ? 0 : toRate(get()).length;
    el.innerHTML = emptyState({ icon: 'certainty', title: 'No outcomes',
      actions: [{ id: 'add', label: 'Add outcome', icon: 'plus', primary: !n },
        ...(n ? [{ id: 'rate', label: `Rate the ${n} analyzed ${n === 1 ? 'outcome' : 'outcomes'}`, primary: true }] : [])] });
    el.querySelector('#add').onclick = () => addOutcome(() => ctx.rerender());
    el.querySelector('#rate')?.addEventListener('click', () => { update(st => { rateAnalysed(st); return st; }); pick = get().grade?.[0]?.id || null; ctx.rerender(); ctx.refreshCounts?.(); });
    return;
  }

  // the page is the summary of findings, one row an outcome (plan v1, owner 5 Dec 2026: "this style might be outdated"); a row's press
  // selects its outcome, whose domains and entry are the right pane's (inspect)
  const all = outcomes();
  const rows = all.map(x => ({ data: x, open: x.id, attrs: x.id === pick ? { 'aria-current': 'true' } : {} }));
  el.innerHTML = `<div class="panel"><div class="panel-body tight">${dataTable({ id: 'cert-sof', label: 'Summary of findings', cls: 'an-res', overflow: false, search: false, tools: false, onRow: id => { pick = id; ctx.rerender(); ctx.openDetails?.(); ctx.refreshDetails?.(); },
    columns: [
      { key: 'name', label: 'Outcome', cell: x => esc(x.name || 'Unnamed outcome'), sort: x => x.name || '' },
      // the counts and the result as the summary of findings reads them (lib/sof.mjs gradeCounts, effectText), each number with its noun
      { key: 'size', label: 'Patients and studies', cell: x => esc(countsWords(gradeCounts(get(), x)) || '—'), sort: x => Number(gradeCounts(get(), x).participants) || 0 },
      { key: 'effect', label: 'Effect', cell: x => esc(effectText(x) || '—'), sort: x => effectText(x) },
      { key: 'certainty', label: 'Certainty', cell: x => `<strong>${esc(certainty(x).final)}</strong>`, sort: x => LEVELS.indexOf(certainty(x).final) },
    ], rows })}</div></div>`;
  wireDataTable(el, 'cert-sof', { say: ctx.say });
}

/** The selected outcome's ratings and its summary-of-findings entry: the right pane's sections (plan v1: the table on the page, the domains in the pane). */
function outcomeForm(o, ctx) {
  const c = certainty(o);
  const textField = (label, attrs, value, extra = '', aria = label) => formField(label, `<input ${attrs} value="${esc(value)}" aria-label="${esc(aria)}"${extra}>`);
  const selectField = (label, attrs, options, after = '', extra = '') => formField(label, `<select ${attrs} aria-label="${esc(label)}"${extra}>${options}</select>${after}`);
  const choices = (list, current) => list.map(([v, l]) => `<option value="${esc(v)}"${String(current ?? '') === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('');
  // a domain's judgement is a row of the ratings list: its name, what the evidence says under it, the judgement at the row's end
  const rateSelect = (d, table, disabled) => `<select data-rate="${esc(d.id)}" data-o="${esc(o.id)}" aria-label="${esc(d.label)}"${disabled ? ' disabled' : ''}>${choices(table.map(r => [r.value, r.label]), o.ratings?.[d.id])}</select>`;
  // a field whose value is a long phrase (an analysis's name, "0.33 (95% CI 0.15 to 0.51)") takes two columns of the form
  const wide = html => html.replace('<label class="field ui-field"', '<label class="field ui-field" data-span="2"');
  const input = (k, label, extra = '') => textField(label, `data-o="${esc(o.id)}" data-k="${k}"`, o[k] || '', extra);
  const doms = c.overridden ? [] : downgrades(o);
  const s = get(), link = linkedOutcome(s, o), pooled = pooledSummary(s, link);
  const [compLabel, absLabel] = absoluteLabels(pooled?.family || (link ? measureOf(link.measure).family : 'binary'));
  const stale = pooled && o.filledFrom && o.filledFrom !== pooled.identity;
  const linkChoice = o.analysisOutcome === 'none' ? 'none' : link?.id || 'none';
  const absolute = absoluteOf(s, o);
  const needsReason = c.overridden && !String(o.overrideReason || '').trim();
  const pbFacts = link ? publicationBiasFacts(analysisOf(s, link.id)) : [];
  // what the linked pooled result says, beside the domain it bears on: text, never a rating
  const hints = suggestionsFor(s, o);
  // what the appraisals of the outcome's studies say, beside risk of bias: counts per instrument, never a rating (lib/grade-appraisal.mjs)
  function robHint() {
    const facts = link ? appraisalFacts(s, link.id, studies(s)) : [];
    return facts.length > 1 ? `<span class="cert-hint meta" data-hint="rob-appraisal">${facts.map(([l, t]) => `${esc(l)}: ${esc(t)}`).join('<br>')}</span>` : '';
  }
  function hint(id) {
    const h = hints?.[id];
    if (!h) return '';
    const facts = id === 'publication' ? [] : h.facts;
    // the pooled result's facts, then a toned glyph and a short word; the sentence that says why is the tooltip (owner, 31 Oct 2026: fewer prose warnings)
    const flag = h.signals?.length;
    return `<span class="cert-hint meta" data-hint="${esc(id)}" title="${esc(h.suggestion)}">${facts.map(([l, t]) => `${esc(l)} ${esc(t)}`).join('; ')}${facts.length ? '<br>' : ''}`
      + `<span class="cert-flag" data-flag="${flag ? 'warn' : 'none'}">${icon(flag ? 'warn' : 'check', { size: 12 })}<span>${flag ? 'Consider rating down' : 'No signal to rate down'}</span></span><span class="visually-hidden">${esc(h.suggestion)}</span></span>`;
  }

  // a domain rated down takes its footnote in the row under it, a two-line box so a long reason is read whole (6 Dec 2026: one-line boxes cut it);
  // a drafted one is checked from that row's end
  const footnoteRow = d => {
    const x = o.explanations?.[d.id], draft = unchecked(x);
    return uiRow({ cls: draft ? 'cert-foot' : 'cert-foot cert-foot-plain', main: { html: `<textarea rows="2" data-o="${esc(o.id)}" data-x="${esc(d.id)}"${draft ? ' class="provisional" title="Drafted by a model, not checked"' : ''} aria-label="${esc(d.label)} footnote" placeholder="Downgraded for ${esc(d.reason)}.">${esc(explanationText(x))}</textarea>` },
      cells: [draft ? { col: 'judgement', kind: 'control', html: `<button type="button" class="ui-act" id="cert-check-${esc(d.id)}" data-check-o="${esc(o.id)}" data-check-x="${esc(d.id)}">${icon('check', { size: 14 })}<span>Checked</span></button>` } : { col: 'judgement', kind: 'text', html: '' }] });
  };
  const downIds = new Set(doms.map(d => d.id));
  const start = DESIGNS.find(d => d.id === o.design);
  // rating up applies only to observational evidence not rated down (GRADE); its rows show where it applies or where one was set before
  const showUp = c.canUpgrade || UPGRADE.some(d => o.ratings?.[d.id] && o.ratings[d.id] !== 'none');
  const ratingRows = [
    uiRow({ main: { html: '<span>Study design</span>', detail: start?.start ? [`Start: ${esc(start.start)}`] : [] },
      cells: [{ col: 'judgement', kind: 'control', html: `<select data-o="${esc(o.id)}" data-k="design" aria-label="Design">${choices(DESIGNS.map(d => [d.id, d.label]), o.design)}</select>` }] }),
    ...DOWNGRADE.flatMap(d => {
      const extra = d.id === 'rob' ? robHint() : hint(d.id);
      const pb = d.id === 'publication' && pbFacts.length ? pbFacts.map(([l, t]) => `${esc(l)}: ${esc(t)}`).join('<br>') : '';
      return [uiRow({ main: { html: `<span>${esc(d.label)}</span>`, detail: [extra, pb].filter(Boolean), wrap: true },
        cells: [{ col: 'judgement', kind: 'control', html: rateSelect(d, DOWNGRADE_RATINGS, false) }] }),
      ...(downIds.has(d.id) ? [footnoteRow(doms.find(x => x.id === d.id))] : [])];
    }),
    ...(showUp ? UPGRADE.map(d => uiRow({ main: { html: `<span>${esc(d.label)}</span>` },
      cells: [{ col: 'judgement', kind: 'control', html: rateSelect(d, UPGRADE_RATINGS, !c.canUpgrade) }] })) : []),
    uiRow({ cls: 'cert-result', main: { html: `<strong>Certainty</strong>`, detail: c.overridden ? [`From ratings: ${esc(c.level)}`] : [] },
      cells: [{ col: 'judgement', kind: 'control', html: `<select data-o="${esc(o.id)}" data-k="override" aria-label="Certainty">${choices([['', c.rated ? c.level : c.final], ...[...LEVELS].reverse().map(l => [l, `${l}, set by hand`])], c.overridden ? o.override : '')}</select>` }] }),
    ...(c.overridden ? [uiRow({ depth: 1, main: { html: `<input type="text" data-o="${esc(o.id)}" data-k="overrideReason" value="${esc(o.overrideReason || '')}" aria-label="Reason"${needsReason ? ' aria-invalid="true" placeholder="Reason needed"' : ' placeholder="Reason"'}>` },
      cells: [{ col: 'judgement', kind: 'text', html: '' }] })] : []),
  ];
  const html = `<div class="cert-form ui-flush">
      <div class="an-settings" data-wide>${input('name', 'Outcome')}</div>
      ${uiList({ id: 'cert-ratings', label: 'GRADE ratings', cls: 'cert-ratings', cols: ['judgement'], rows: ratingRows })}
      ${uiBar({ kind: 'head', label: 'Summary of findings', id: 'cert-sof-head', lead: { title: 'Summary of findings' },
        ...(stale ? { status: { id: 'cert-sof-state', text: 'Pooled result changed', ch: 24 } } : o.filledFrom && pooled ? { status: { id: 'cert-sof-state', text: 'From pooled analysis', ch: 24 } } : {}),
        actions: [...(pooled ? [{ id: 'cert-fill', label: stale ? 'Fill again' : 'Fill from analysis', icon: 'analysis', attrs: { 'data-fill': o.id } }] : []),
          { id: 'cert-abs', label: 'Absolute effect', icon: 'table', disabled: !absolute, attrs: { 'data-abs': o.id } }] })}
        <div class="an-settings">${wide(selectField('Pooled analysis', `data-link="${esc(o.id)}"`, choices([['none', 'Not linked'], ...outcomes2(s).map(x => [x.id, `${x.name} (${x.measure}${analysisOf(s, x.id) ? '' : ', not run'})`])], linkChoice)))}</div>
        <div class="an-settings">
          ${input('participants', 'Participants')}
          ${input('studies', 'Studies')}
          ${textField('Patients, intervention', `data-o="${esc(o.id)}" data-ev="intervention"`, o.events?.intervention || '', ' placeholder="45/120"')}
          ${textField('Patients, comparator', `data-o="${esc(o.id)}" data-ev="comparator"`, o.events?.comparator || '', ' placeholder="60/118"')}
          ${wide(input('effect', 'Relative effect'))}
          ${input('comparatorRisk', compLabel)}
          ${input('absolute', absLabel)}
          ${selectField('Importance', `data-o="${esc(o.id)}" data-k="importance"`, choices([['', 'Not stated'], ...IMPORTANCE.map(x => [x, x])], o.importance || ''))}</div>
        <div class="an-settings" data-wide>${input('comment', 'Comment')}</div>
    </div>`;

  const redo = () => { ctx.rerender(); ctx.refreshDetails?.(); };
  const wire = el => {
    el.querySelectorAll('[data-o]').forEach(inp => {
      if (inp.dataset.rate) return;
      const write = () => {
        const { o: id, k, x: domain, ev } = inp.dataset;
        update(st => {
          st.grade = (st.grade || []).map(g => g.id !== id ? g
            : ev ? { ...g, events: { ...(g.events || {}), [ev]: inp.value } }
            : domain ? { ...g, explanations: { ...(g.explanations || {}), [domain]: inp.value } }
            : { ...g, [k]: inp.value });
          return st;
        });
      };
      if (inp.tagName === 'SELECT') inp.onchange = () => { write(); redo(); };
      else inp.oninput = () => {
        write();
        // typing the comparator risk or the effect decides whether the absolute effect can be calculated
        const b = el.querySelector('[data-abs]'), now = get().grade?.find(g => g.id === o.id);
        if (b && now) b.disabled = !absoluteOf(get(), now);
      };
    });

    // The row's name is its outcome's: a new name renames the outcome everywhere, or links the row to the outcome of that name.
    el.querySelector('[data-k="name"]').onchange = e => { update(st => { nameAt(st, 'grade', o.id, e.target.value); return st; }); redo(); ctx.refreshCounts?.(); };

    // Checking a drafted footnote keeps its text and marks it read by a person.
    el.querySelectorAll('[data-check-x]').forEach(b => b.onclick = () => {
      const { checkO: id, checkX: domain } = b.dataset;
      update(st => {
        st.grade = (st.grade || []).map(g => g.id !== id || !unchecked(g.explanations?.[domain]) ? g
          : { ...g, explanations: { ...g.explanations, [domain]: { ...g.explanations[domain], ...checkedStamp() } } });
        return st;
      });
      redo(); ctx.refreshCounts();
    });

    el.querySelectorAll('[data-rate]').forEach(sel => sel.onchange = () => {
      const { rate: r, o: id } = sel.dataset;
      update(st => {
        st.grade = (st.grade || []).map(x => x.id === id
          ? { ...x, ratings: { ...x.ratings, [r]: sel.value } } : x);
        return st;
      });
      redo();
    });

    el.querySelector('[data-link]').onchange = e => {
      // the row reports that outcome and takes its name; Not linked keeps the name it has
      update(st => linkPlace(st, 'grade', o.id, e.target.value));
      redo(); ctx.refreshCounts?.();
    };
    el.querySelector('[data-fill]')?.addEventListener('click', () => { fillFromAnalysis(o.id); redo(); ctx.refreshCounts(); });
    el.querySelector('[data-abs]').onclick = () => {
      const now = get().grade?.find(g => g.id === o.id), x = now && absoluteOf(get(), now);
      if (!x) return;
      update(st => { st.grade = (st.grade || []).map(g => g.id !== o.id ? g
        : { ...g, comparatorRisk: x.comparator, absolute: `${x.intervention}; ${x.difference}` }); return st; });
      redo();
    };

  };
  return { html, wire };
}

/**
 * The absolute effect of a row: from the reviewer's assumed comparator risk and
 * the linked pooled relative effect, or the relative effect typed in the row
 * when no ratio or risk difference is linked. Null when either is missing.
 */
function absoluteOf(s, o) {
  const pooled = pooledSummary(s, linkedOutcome(s, o));
  const relative = pooled && ABSOLUTE_MEASURES.includes(pooled.measure) ? pooled : parseEffect(o.effect);
  return relative ? absoluteEffect(relative, parseRisk(o.comparatorRisk)) : null;
}

// The outcome of that name, or a new one: a new outcome is set up in Analysis and SWiM too (lib/outcome-links.mjs); an outcome that has a
// row already opens that row. A name two outcomes share gives a row of its own, listed under Outcome links.
async function addOutcome(done) {
  const name = await ask('New outcome', { placeholder: 'Name', confirm: 'Add' });
  if (!name?.trim()) return;
  let id = '';
  update(st => {
    const r = outcomeNamed(st, name.trim());
    if (r.id) { setUpOutcome(st, r.id, { swim: false }); id = usesOf(st, r.id).grade[0]?.id || ''; }
    else { const row = blankOutcome(name.trim()); st.grade = [...(st.grade || []), row]; id = row.id; }
    return st;
  });
  // A row of a pooled outcome starts from its result.
  const row = get().grade?.find(g => g.id === id);
  if (row && !row.filledFrom && pooledSummary(get(), linkedOutcome(get(), row))) fillFromAnalysis(id);
  pick = id;
  done();
}

/** Copies the linked result's studies, participants and relative effect into a row, noting which result. */
function fillFromAnalysis(id) {
  update(st => {
    st.grade = (st.grade || []).map(g => {
      if (g.id !== id) return g;
      const p = pooledSummary(st, linkedOutcome(st, g));
      return p ? { ...g, studies: p.studies, participants: p.participants || g.participants, effect: p.effect, filledFrom: p.identity } : g;
    });
    return st;
  });
}

const participants = o =>
  o.participants || o.studies
    ? `${o.participants || '—'} (${o.studies || '—'})`
    : '—';
