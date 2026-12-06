// Extraction's Overview: where the table stands before its cells. What is decided (a value, or not reported), what a model proposed and waits
// for a person, what verification still has open (the proof checker's state, else the reviewers' records) and the fields, least done first;
// each row opens its place (a field's summary, a study's row in the table). The Model extraction section appears only while a model has
// something to act on; the counts are the data summary's: the included studies and every field of the table.
import { lib_html$esc as esc, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_ui_components$uiLink as uiLink, lib_ui_components$countHeading as countHeading } from "../boot.mjs";
import { totalsLine } from '../lib/patient-proof.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { recordedIs } from '../lib/value-accuracy.mjs';
import { lib_dates$plural as plural, lib_dates$num as num } from "../boot.mjs";
import { key as cellKey } from '../lib/proposals.mjs';
import { studyCell, indexCellKeys } from '../lib/extraction-summary.mjs';
import { lib_model_names$modelName as modelName } from "../boot.mjs";
import { store$projectGeneration as projectGeneration } from "../boot.mjs";
import { fieldProperty } from '../lib/extraction-properties.mjs';
import { lib_label_text$readableLabel as readableLabel } from "../boot.mjs";
import { pagedList, wirePagedLists } from '../lib/paged-list.mjs';
import { fitSplit } from '../lib/split-fit.mjs';
import { categoryOf, CATEGORIES, instrumentCounts, hasOutcomeRows, isOutcomeColumn } from '../lib/outcome-store.mjs';
import { scaleTitleOf } from '../lib/scale-names.mjs';
import { lib_cells$addressOf as addressOf, lib_cells$cellsOf as cellsOf, lib_cells$checkAt as checkAt } from "../boot.mjs";

const OPEN_PAGE_SIZE = 8;     // the top of the list of studies, not a table of them: the rest is a page away
const FIELDS_BAR_MIN = 540;
const HUB_SPLIT = 1200;       // the hub's width from which its fields stand beside progress and verification (W6 review, 6 Nov 2026)
const FIELDS_PAGE_SIZE = 24;   // one compact line a field: a page is a screen and a half
const PROGRESS_METER = 640;   // drawn near the width it is shown at (300 to 800 px across window sizes), so its rounded ends stay round when stretched

/**
 * The counts the page draws, from the table model: { studies, fields, cells, filled, nr, pending, empty, values, unsettled, fieldRows, studyRows,
 * unsettledRows }. A cell is read as the data summary reads it (lib/extraction-summary.mjs studyCell: its own value, else its arms', with the
 * project's groupings), so a field shows here the count its summary shows: present is filled, not reported is its own count (a decision, as a
 * value is), a missing cell with a proposal waits, the rest are empty. A value is settled when a reviewer's record (valueChecks) agrees with it.
 */
export function hubCounts({ st, cols: all, counted, pend, templateId = null, arms = null }) {
  const maps = st.extractionSummary?.fields || {};
  // an outcome entry's statistics are counted per instrument (lib/outcome-store.mjs instrumentCounts, the counts of instrumentCoverage), not as a study's cells
  const t = (st.templates || []).find(x => x.id === templateId) || (st.templates || []).find(x => (x.columns || []).some(c => c.id === all[0]?.id)) || null;
  // a part column of an outcome statistic (lib/outcome-store.mjs isOutcomeColumn) is an outcome column too
  const cols = all.filter(c => !isOutcomeColumn(t, c)), outcomes = hasOutcomeRows(t) ? instrumentCounts(st, t, { studies: counted.map(p => p.id) }) : [];
  arms ||= fieldArms(st, new Set(cols.map(c => c.id)));
  const fieldRows = cols.map(c => ({ id: c.id, label: c.label, unit: c.unit, category: categoryOf(c), property: fieldProperty(c), filled: 0, nr: 0, na: 0, pending: 0, empty: 0 }));
  const studyRows = counted.map(p => ({ id: p.id, label: p.label || p.title || 'Untitled', empty: 0, pending: 0, unsettled: 0 }));
  const settled = (pid, { cell, v }) => { const rec = checkAt(st, cell);
    return !!rec && (!!rec.settled || rec.verdict === 'agree' || rec.verdict === 'not-in-paper') && recordedIs(String(rec.recorded ?? ''), String(v?.reported_value ?? ''), v?.qualifier); };
  const pendingScopes = indexCellKeys(pend);
  const families = new Map(), knownFamilies = new Set(fieldRows.filter(f => f.property).map(f => f.property.name));
  for (const f of fieldRows) {
    if (f.property) continue;
    const bare = String(f.label || '').replace(/\s*\([^)]*\)$/, '').trim();
    if (knownFamilies.has(bare)) f.property = { name: bare, part: 'As reported' };
  }
  for (const f of fieldRows) if (f.property) {
    const key = JSON.stringify([f.category, f.property.name, f.property.pair ? f.property.units || f.unit || '' : '']);
    f.family = key;
    if (!families.has(key)) families.set(key, { id: key, index: families.size, name: f.property.name, pair: !!f.property.pair, fields: [], parts: new Set(), any: 0, complete: 0 });
    const family = families.get(key);
    family.fields.push(f.id);
    family.parts.add(f.property.part);
  }
  // Repeated property labels do not identify a unique measurement. Keep those original fields individually pageable.
  for (const [key, family] of families) if (family.parts.size !== family.fields.length || family.fields.length < 2) families.delete(key);
  for (const f of fieldRows) if (!families.has(f.family)) delete f.family;
  let filled = 0, nr = 0, na = 0, pending = 0, values = 0, unsettled = 0;
  studyRows.forEach((s, i) => {
    const scopes = new Map();
    cols.forEach((c, j) => {
      const k = cellKey(counted[i].id, c.id), f = fieldRows[j], { state, cells } = studyCell(st, arms, k, maps[c.id] || null);
      if (state === 'present') {
        filled++; f.filled++; values++;
        if (f.family) {
          if (!scopes.has(f.family)) scopes.set(f.family, new Map());
          const byScope = scopes.get(f.family);
          for (const { cell } of cells) {
            const suffix = cell.slice(k.length);
            if (!byScope.has(suffix)) byScope.set(suffix, new Set());
            byScope.get(suffix).add(f.id);
          }
        }
        const open = cells.find(x => !settled(s.id, x));
        if (open) { unsettled++; s.unsettled++; s.firstUnsettled ||= open.cell.slice(s.id.length + 1); }
      }
      else if (state === 'not_reported') { nr++; f.nr++; }
      // not applicable is decided as not reported is, and is counted with it (`na` says how many of them)
      else if (state === 'not_applicable') { nr++; f.nr++; na++; f.na++; }
      else if (pend.has(k) || pendingScopes.has(k)) {
        pending++; f.pending++; s.pending++;
        s.firstPending ||= pend.has(k) ? c.id : pendingScopes.get(k)[0].slice(s.id.length + 1);
      }
      else { s.empty++; f.empty++; s.firstEmpty ||= c.id; }
    });
    for (const [key, byScope] of scopes) {
      const family = families.get(key);
      family.any++;
      if (!family.pair) continue;
      // A shared entry value also applies to its arms. Never pair limits from different entries or arms.
      if ([...byScope].some(([scope, fields]) => {
        if (fields.size === family.fields.length) return true;
        const arm = scope.indexOf('@');
        if (arm < 0) return false;
        const common = byScope.get(scope.slice(0, arm));
        return common && family.fields.every(id => fields.has(id) || common.has(id));
      })) family.complete++;
    }
  });
  const cells = counted.length * cols.length;
  return { families, templateId: t?.id || templateId, studies: counted.length, fields: cols.length, cells, filled, nr, na, pending, empty: cells - filled - nr - pending, values, unsettled,
    // what needs work first: the fields with the most empty cells, then the least reported
    fieldRows: fieldRows.sort((a, b) => b.empty - a.empty || b.pending - a.pending || a.filled / Math.max(1, counted.length) - b.filled / Math.max(1, counted.length) || a.label.localeCompare(b.label)),
    studyRows: studyRows.filter(s => s.empty || s.pending).sort((a, b) => b.empty - a.empty || b.pending - a.pending),
    unsettledRows: studyRows.filter(s => s.unsettled).sort((a, b) => b.unsettled - a.unsettled || a.label.localeCompare(b.label)),
    // each scale with its whole name (lib/scale-names.mjs), for its heading's tooltip
    outcomes: outcomes.map(g => ({ ...g, title: g.instrument ? scaleTitleOf(st, g.instrument) : g.label })) };
}

/** A share as a meter: neutral fills, the numbers beside it carry the values. `a` is the first part (a value), `b` the second (not reported). */
const meter = (a, of, w = 80, b = 0, fluid = false) => { const x = (w * a) / Math.max(1, of), y = (w * b) / Math.max(1, of);
  return `<svg class="syn-mini syn-meter" width="${w}" height="8" viewBox="0 0 ${w} 8"${fluid ? ' preserveAspectRatio="none"' : ''} aria-hidden="true"><rect class="syn-meter-bg" width="${w}" height="8" rx="2"/>${b ? `<rect class="syn-meter-nr" width="${x + y}" height="8" rx="2"/>` : ''}<rect class="syn-meter-fg" width="${x}" height="8" rx="2"/></svg>`; };
const parts = xs => xs.filter(Boolean).map(esc);
const row = (k, v) => `<dt>${esc(k)}</dt><dd>${v}</dd>`;

/** The Model extraction section: only what a model has to act on, each as a count and an action; '' when there is none. */
function modelSection(h, run) {
  const acts = [
    h.empty && { id: 'ext-hub-fill', label: 'Fill empty cells', icon: 'run', disabled: !!run.running },
    h.pending && { id: 'ext-hub-review', label: 'Review proposals', icon: 'checklist' },
    run.clean && { id: 'ext-hub-clean', label: 'Accept clean', icon: 'check' }].filter(Boolean).map((a, i) => ({ ...a, ...(i === 0 ? { role: 'primary' } : {}) }));
  if (!acts.length) return '';
  const props = [
    h.empty ? row('Model', run.model ? `<span title="${esc(run.model)}">${esc(modelName(run.model))}</span>` : '<span class="meta">Not connected</span>') : '',
    h.empty ? row('Empty cells', `${num(h.empty)} in ${plural(h.studyRows.filter(s => s.empty).length, 'study', 'studies')}`) : '',
    h.pending ? row('Waiting for review', `${plural(h.pending, 'proposal')}${run.clean ? `, ${num(run.clean)} clean` : ''}`) : ''].join('');
  return `<section class="syn-sec"><h3>Model extraction</h3>${props ? `<dl class="props ext-hub-props">${props}</dl>` : ''}
    ${uiBar({ kind: 'foot', label: 'Model extraction', id: 'ext-hub-acts', actions: acts })}</section>`;
}

/**
 * What verification still has open: the studies with the most open values, from the proof checker's findings (run.proof, lib/proof-state.mjs
 * openValues) when it has run, else the reviewers' records of the values. A section of its own, titled with its count; '' with nothing open.
 */
function openStudiesSection(h, run) {
  const p = run.proof, items = p ? p.rows : h.unsettledRows;
  if (!items.length) return '';
  const page = pagedList('ext-hub-open', items, { label: 'studies', size: OPEN_PAGE_SIZE });
  const list = uiList({ label: 'Open values by study', cols: ['count'], rows: page.items.map(s => {
    const why = p && (s.error || s.contradicted || s.stale) ? parts([s.stale && `${num(s.stale)} changed since proof`, s.error && `${num(s.error)} in error`, s.contradicted && `${num(s.contradicted)} contradicted by the paper`, s.unproven && `${num(s.unproven)} not proven`]).join(', ') : '';
    return uiRow({ main: { html: uiLink({ label: s.label, title: why, attrs: { 'data-hub-study': s.id, ...((s.at || s.firstUnsettled) ? { 'data-hub-at': s.at || s.firstUnsettled } : {}) } }) },
      cells: [{ col: 'count', kind: 'text', ch: 8, html: esc(num(p ? s.open : s.unsettled)) }] }); }) });
  return `<section class="syn-sec">${countHeading({ title: 'Open values by study', count: num(items.length), countLabel: 'Studies' })}<div class="ui-flush">${list}</div>${page.pager}</section>`;
}

/** A statistic named alone under its time point's heading: "Mean", "SD", "95% CI"; the sample size stays "n". */
const statWord = x => { const w = x.word || x.label; return w === 'n' ? w : w.replace(/^./, ch => ch.toUpperCase()); };
/**
 * Pageable measurements in category order, least complete first. Each scale carries the statistics its studies report, grouped by time point.
 */
export function fieldItems(h) {
  const out = [], byId = new Map(h.fieldRows.map(f => [f.id, f]));
  for (const c of CATEGORIES) {
    const rows = h.fieldRows.filter(f => (f.category || 'study') === c.id), grouped = new Set();
    for (const f of rows) {
      const family = h.families?.get(f.family);
      if (!family || family.fields.length === 1) { out.push({ ...f, group: c.label }); continue; }
      if (grouped.has(f.family)) continue;
      grouped.add(f.family);
      const members = family.fields.map(id => byId.get(id));
      const order = ['As reported', 'Coded', 'Statistic', 'Value', 'Unit', 'Count', 'Denominator', 'Lower limit', 'Upper limit'];
      const rank = f => {
        const index = order.indexOf(f.property.part.replace(/\s*\([^)]*\)$/, ''));
        return index < 0 ? order.length : index;
      };
      members.sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
      out.push({ family, members, group: c.label });
    }
    if (c.id !== 'outcomes') continue;
    for (const [index, g] of (h.outcomes || []).entries()) {
      const statistics = g.points.flatMap(p => p.stats.filter(x => x.reported + x.derived + x.nr > 0).map(x => ({
        stat: true, instrument: g.label, point: p.label, label: statWord(x), full: x.label,
        filled: x.reported + x.derived, nr: x.nr, empty: x.empty, pending: 0, of: g.studies })));
      if (statistics.length) out.push({ group: c.label, scale: g.label, title: g.title || g.label, studies: g.studies, statistics,
        id: JSON.stringify(['instrument', g.instrument]), index });
    }
  }
  return out;
}
/** The fields, one compact line each, their columns aligned down the list (a subgrid, as the Overview's stages are): name, bar, counts. */
function fieldsSection(h) {
  const waiting = h.pending > 0, page = pagedList('ext-hub-fields', fieldItems(h), { label: 'fields', size: FIELDS_PAGE_SIZE });
  const n = x => (x ? num(x) : '');
  const cell = (cls, html) => `<span class="ext-hub-n ${cls}">${html}</span>`;
  const heading = (name, cls = '') => `<p class="ext-hub-fgroup${cls}" role="listitem">${esc(name)}</p>`;
  const rows = page.items.map((f, i) => (f.group !== page.items[i - 1]?.group ? heading(f.group) : '') + line(f)).join('');
  // a group of fields is a row of the same columns as a field (owner, 21 Nov 2026: its name stood on another edge, with no bar or count):
  // its name and what it holds, then, when it counts studies (`tally`), the bar and the count under Reported
  function grouped(id, name, meta, label, children, pager, title, tally = null) {
    const body = `<div class="ext-hub-members" role="list" aria-label="${esc(label)}">${children}</div>${pager}`;
    const counts = tally ? `<span class="ext-hub-fbar">${meter(tally.done, tally.of, 96, 0, true)}</span>${cell('rep', num(tally.done))}` : '';
    return `<div role="listitem" class="ext-hub-family"${title ? ` title="${esc(title)}"` : ''}><details class="ui-disclosure" data-field-family="${esc(id)}"><summary>`
      + `<span class="ext-hub-fname"><span class="ui-disclosure-title">${esc(name)}</span>${meta ? `<span class="meta ui-disclosure-meta">${esc(meta)}</span>` : ''}</span>${counts}</summary>`
      + `<div class="ui-disclosure-body">${body}</div></details></div>`;
  }
  // what a group holds, in its members' own words without their units: "As reported, coded", "As reported, statistic, value, SD"
  function partsOf(members) { const w = [...new Set(members.map(m => m.property.part.replace(/\s*\([^)]*\)$/, '')))].map((x, i) => (i && !/^[A-Z]{2,}/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x)); return w.join(', '); }
  function line(f) {
    if (f.statistics) {
      const stats = pagedList(`ext-hub-scale-${f.index}`, f.statistics, { label: 'statistics', size: FIELDS_PAGE_SIZE });
      const children = stats.items.map((stat, i) => (stats.items[i - 1]?.point === stat.point ? '' : heading(stat.point, ' ext-hub-fpoint')) + line(stat)).join('');
      return grouped(f.id, f.scale, plural(f.studies, 'study', 'studies'), f.scale, children, stats.pager, f.title);
    }
    if (f.members) {
      const g = f.family, partial = g.any - g.complete;
      const pair = g.pair && g.fields.length === 2;
      const counts = pair
        ? `${plural(g.complete, 'study', 'studies')} with both${partial ? ', ' + num(partial) + ' partial' : ''}`
        : `${plural(g.any, 'study', 'studies')} with data`;
      const members = pagedList(`ext-hub-parts-${g.index}`, f.members, { label: 'properties', size: FIELDS_PAGE_SIZE });
      const children = members.items.map(r => line({ ...r, label: r.property.part, full: r.label })).join('');
      // a pair says how many studies have both; any other group says what it holds, its count under Reported
      return grouped(g.id, g.name, pair ? counts : partsOf(f.members), g.name, children, members.pager, `${g.name}: ${counts}`, { done: pair ? g.complete : g.any, of: h.studies });
    }
    const name = f.stat ? f.label : readableLabel(f.unit ? `${f.label} (${f.unit})` : f.label), of = f.of || h.studies;
    const counts = `${cell('rep', num(f.filled))}${cell('nr', n(f.nr))}${cell('emp', n(f.empty))}${waiting ? cell('wait', n(f.pending)) : ''}`;
    const title = esc(`${f.stat ? `${f.instrument}, ${f.full || name}` : (f.full || name)}: ${f.filled} reported, ${f.nr} not reported${f.na ? ` (${f.na} of them not applicable)` : ''}, ${f.empty} empty${f.pending ? `, ${f.pending} waiting` : ''}${f.stat ? ` of ${plural(of, 'study', 'studies')}` : ''}`);
    // an outcome statistic counts studies of its instrument; its row opens nothing of its own
    if (f.stat) return `<div class="ext-hub-frow ext-hub-fstat" role="listitem" title="${title}"><span class="ext-hub-fname">${esc(name)}</span><span class="ext-hub-fbar">${meter(f.filled, of, 96, f.nr, true)}</span>${counts}</div>`;
    return `<div class="ext-hub-item" role="listitem"><button type="button" class="ext-hub-frow" data-hub-field="${esc(f.id)}" title="${title}">`
      + `<span class="ext-hub-fname">${esc(name)}</span><span class="ext-hub-fbar">${meter(f.filled, of, 96, f.nr, true)}</span>${counts}</button></div>`; }
  return `<section class="syn-sec"><h3>Fields</h3><div class="ext-hub-fields" role="list" aria-label="Fields, least done first"${waiting ? ' data-waiting' : ''}>
    <div class="ext-hub-fhead" aria-hidden="true"><span>Field</span><span class="ext-hub-fbar"></span>${cell('rep', 'Reported')}${cell('nr', 'Not reported')}${cell('emp', 'Empty')}${waiting ? cell('wait', 'Waiting') : ''}</div>${rows}</div>${page.pager}</section>`;
}

/**
 * The three progress rows: what is decided, what the checker or a reviewer has settled, what a person checked. Each is "done of base unit" with a
 * meter and what is left; its base differs (cells, values, checks or studies), so each says so in its detail and title.
 */
function progressRows(h, run) {
  const p = run.proof, pc = run.people?.items ? run.people : null, rows = [];
  const decided = h.filled + h.nr;
  // a review pooled per patient: its values are the patient table's, counted first, so the study fields below do not read as the
  // review's whole extraction (4 Dec 2026: a pooled case review's 109 patients behind "0 of 402 cells")
  const pt = run.patients;
  if (pt?.patients) rows.push({ label: 'Patient data', base: h.studies, unit: 'studies', done: pt.studies,
    detail: [plural(pt.patients, 'patient'), `${num(pt.cells)} cells, ${num(pt.quoted)} quoted`, pt.other && `${num(pt.other)} not from an included study`],
    title: 'Included studies with at least one patient in Patient data.', open: { kind: 'patients', title: 'Open Patient data' } });
  // the proof checker's reading of the patient cells (lib/patient-proof.mjs); the authors' own case has no paper to check against
  const pp = pt?.patients ? run.patientProof : null;
  // the base is the values the checker read (a value with evidence); one without (a column the review derives, a row with no quote yet) is
  // named as not checked, not counted as left
  if (pp?.checked) { const b = pp.byStatus, done = b.proven + b.quoted + b.decision + b.absent;
    // the line says what is open, worst first; the whole tally is the row's title
    const open = [['conflict', 'the paper gives another value', true], ['error', 'in error', true], ['changed', 'changed since the check'], ['unproven', 'not proven'], ['none', 'not checked']]
      .filter(([k]) => b[k]).map(([k, w, bad]) => ({ text: `${num(b[k])} ${w}`, bad, list: `patient:${k}` }));
    // each count opens the values it counts, and Left all of them (5 Dec 2026, owner: "it is hard to find which ones had the errors")
    rows.push({ label: 'Patient values settled', base: pp.checked, unit: 'values', done, left: pp.checked - done, detail: open.length ? open : ['Nothing open'], list: 'patient:open',
      title: `${totalsLine(pp)}. Checks by a person are counted separately.`, open: { kind: 'patients', title: 'Open Patient data' } }); }
  rows.push({ label: pt?.patients ? 'Study fields filled' : 'Cells decided', base: h.cells, unit: 'cells', done: decided, parts: [h.filled, h.nr],
    // Left says how many are empty: the line says what the decided ones are, what waits, and how much is whole
    detail: [`${num(h.filled)} with a value`, `${num(h.nr - (h.na || 0))} not reported`, h.na && `${num(h.na)} not applicable`, h.pending && `${num(h.pending)} waiting for review`,
      `${num(h.fieldRows.filter(f => f.filled + f.nr === h.studies).length)} of ${plural(h.fields, 'field', 'fields')} complete`],
    title: `A cell is one study's field: ${num(h.studies)} studies × ${num(h.fields)} fields. Outcome statistics are counted per scale under Fields.`,
    open: { kind: 'cells', title: 'Open the study with the most cells left' } });
  if (p) {
    const left = p.unproven + p.error + p.contradicted + (p.stale || 0), open2 = [p.contradicted && { text: `${num(p.contradicted)} the paper gives another value`, bad: true, list: 'study:contradicted' }, p.error && { text: `${num(p.error)} in error`, bad: true, list: 'study:error' },
      p.stale && { text: `${num(p.stale)} changed since proof`, list: 'study:stale' }, p.unproven && { text: `${num(p.unproven)} not proven`, list: 'study:unproven' }].filter(Boolean);
    const closed = [p.proven && `${num(p.proven)} proven directly`, p.interpretation && `${num(p.interpretation)} proven on an interpretation`, p.axiom && `${num(p.axiom)} resting on a decision`].filter(Boolean);
    rows.push({ label: pt?.patients ? 'Study values settled' : 'Values settled', base: p.values, unit: 'values', done: p.proven + p.interpretation + p.axiom, left,
      detail: open2.length ? open2 : ['Nothing open'], list: 'study:open',
      title: `${closed.join(', ') || 'None settled'}. Checks by a person are counted separately.`,
      open: { kind: 'values', title: 'Open the study with the most unresolved values' } });
  } else if (h.values) rows.push({ label: 'Agreed by a reviewer', base: h.values, unit: 'values', done: h.values - h.unsettled, left: h.unsettled,
    // what is open is the row's Left: the detail does not say it again
    detail: h.unsettled ? '' : 'Nothing open', title: 'A value counts when a reviewer\'s record agrees with it as it stands now.',
    open: { kind: 'values', title: 'Open the study with the most open values' } });
  if (pc) {
    const vl = (pc.lists || []).filter(l => l.kind === 'value');
    if (vl.length) { const asked = vl.reduce((n, l) => n + l.asked, 0), done = vl.reduce((n, l) => n + l.done, 0), next = vl.find(l => l.done < l.asked);
      // the checks are made in Screening › Verify: the Left opens the first value list with checks left (W13, finding 1)
      // a line each list, by its name: its key (L0A, L5) is the project's own bookkeeping, not a word for the reader (owner, 15 Nov 2026)
      rows.push({ label: 'Checked by a person', base: asked, unit: 'checks', done, detail: '', lines: vl.map(l => ({ name: l.name || l.id, figure: `${num(l.done)} of ${num(l.asked)}` })),
        title: 'Checks a person was asked to make on extracted values, over all value lists.',
        open: next && { kind: 'person-check', list: next.id, title: `Check ${next.name || next.id} in Screening › Verify` } }); }
    else { const d = pc.data || { n: pc.items, checked: pc.checked };
      rows.push({ label: 'Checked by a person', base: d.n, unit: 'studies', done: d.checked, detail: '',
        title: 'Studies whose extracted values a person has checked.' }); }
  }
  return rows.map(r => ({ ...r, left: r.left ?? Math.max(0, r.base - r.done) }));
}
// a row that leads somewhere is one button, pressed anywhere (owner, 5 Dec 2026: a card with one action is the action); its Left ends in a chevron
const progressHtml = rows => `<div class="ext-hub-prog" role="list" aria-label="Progress">
  <div class="ext-hub-phead" aria-hidden="true"><span></span><span></span><span class="ext-hub-n">Done</span><span class="ext-hub-n">Left</span></div>${rows.map(progressRow).join('')}</div>`;
/** One progress row, a list item of the progress list: a button when it leads somewhere, else a plain row. */
function progressRow(r) {
  // a row whose counts each open their values (r.list): the counts and Left are its links, the row itself is no button
  const lists = !!r.list && (!!r.left || (Array.isArray(r.detail) && r.detail.some(d => d?.list)));
  const left = !r.left ? '' : lists ? uiLink({ label: num(r.left), icon: 'chevron-right', title: 'Show these values', attrs: { 'data-hub-values': r.list } })
    : `${esc(num(r.left))}${r.open ? icon('chevron-right', { size: 14 }) : ''}`;
  const inner = `<span class="ext-hub-pname">${esc(r.label)}</span><span class="ext-hub-fbar">${meter(r.parts ? r.parts[0] : r.done, r.base, PROGRESS_METER, r.parts ? r.parts[1] : 0, true)}</span>`
    + `<span class="ext-hub-n">${esc(`${num(r.done)} of ${num(r.base)} ${r.unit}`)}</span><span class="ext-hub-n ext-hub-left">${left}</span>${detailHtml(r)}`;
  const title = r.open && !lists ? `${r.open.title}. ${r.title}` : r.title;
  if (lists || !r.open || !r.left) return `<div class="ext-hub-prow" role="listitem" title="${esc(title)}">${inner}</div>`;
  return `<div class="ext-hub-pitem" role="listitem"><button type="button" class="ext-hub-prow" title="${esc(title)}" data-hub-left="${esc(r.open.kind)}"${r.open.list ? ` data-hub-list="${esc(r.open.list)}"` : ''}>${inner}</button></div>`;
}
// the detail under the meter: its parts with commas between, a problem in the conventional red; or a line a part, its name under the meter and its figure under Done
const detailPart = d => (typeof d !== 'object' ? esc(d) : d.list ? uiLink({ label: d.text, cls: d.bad ? 'ext-hub-bad' : '', attrs: { 'data-hub-values': d.list } })
  : d.bad ? `<span class="ext-hub-bad">${esc(d.text)}</span>` : esc(d.text));
const detailHtml = r => (r.lines?.length ? `<span class="ext-hub-pdetail" data-lines>${r.lines.map(l => `<span class="ext-hub-pline">${esc(l.name)}</span><span class="ext-hub-n">${esc(l.figure)}</span>`).join('')}</span>`
  : `<span class="ext-hub-pdetail">${(Array.isArray(r.detail) ? r.detail.filter(Boolean) : [r.detail].filter(Boolean)).map(detailPart).join(', ')}</span>`);
/** The study a Left opens: the one with the most cells left, or the most open values (the first row of Open values by study). */
const leftStudy = (h, run, kind) => (kind === 'cells' ? h.studyRows[0] : (run.proof ? run.proof.rows : h.unsettledRows)[0]) || null;

/** The page's HTML from its counts and what a run can do: { model, running, clean, rules, disagreements, proof, people }. */
export function hubHtml(h, run = {}) {
  if (!h.studies) return emptyState({ icon: 'extraction', title: 'No studies yet', size: 'inline' });
  const issueLink = (kind, label) => uiLink({ label, attrs: { 'data-hub-issue': kind } });
  const props = [run.rules ? row('Rules', issueLink('rules', run.rules)) : '', run.disagreements ? row('Disagreements', issueLink('disagree', plural(run.disagreements, 'cell'))) : ''].join('');
  let conflicts = '';
  if (run.proof?.paperFindings?.length) {
    const hits = run.proof.paperFindings;
    const page = pagedList('ext-hub-papers', hits, { label: 'studies', size: OPEN_PAGE_SIZE });
    const items = page.items.map(p => uiRow({ main: { html: p.pdf ? uiLink({ label: p.label, attrs: { 'data-hub-paper': p.id } }) : esc(p.label),
      detail: p.findings.map(f => esc(f)).filter(Boolean), wrap: true } }));
    conflicts = `<section class="syn-sec">${countHeading({ title: 'Conflicts within papers', count: num(hits.length), countLabel: 'Studies' })}${uiList({ label: 'Conflicts within papers', rows: items })}${page.pager}</section>`;
  }
  return `<div class="ext-hub" role="region" aria-label="Extraction overview">
    <div class="ext-hub-summary"><section class="syn-sec"><h3>Progress <span class="meta">${esc(plural(h.studies, 'included study', 'included studies'))}</span></h3>${progressHtml(progressRows(h, run))}${props ? `<dl class="props ext-hub-props">${props}</dl>` : ''}</section>
    ${modelSection(h, run)}${openStudiesSection(h, run)}${conflicts}</div>${fieldsSection(h)}</div>`;
}

/**
 * The arm and entry cells under the study cells of `fields` (lib/extraction-summary.mjs armIndex limited to them): the cells studyCell asks
 * for are the same, and the outcome columns' entry keys (Sham: 65,449 of 72,867 values, counted per instrument) are passed over (12 against 47 ms).
 */
export function fieldArms(s, fields) {
  // the cells by reference (a study id may hold ':'); each passed on by its address, the key studyCell reads
  const keys = [];
  for (const r of cellsOf(s)) if (r.outcome == null ? r.arm != null : fields.has(r.column)) keys.push(addressOf(r));
  return indexCellKeys(keys);
}
/** Draws the page and wires its rows and actions to `on`: { fill(anchor), review(), clean(), field(id), study(id, at), left(kind, list) }; `at` is the value key
 * of the study's row, when it has one; `left` opens a person check's list. */
const openFields = new WeakMap();
export function renderHub(el, h, run, on) {
  const generation = projectGeneration();
  let state = openFields.get(el);
  if (!state || state.generation !== generation || state.template !== h.templateId) {
    state = { generation, template: h.templateId, open: new Set() };
    openFields.set(el, state);
  } else {
    for (const d of el.querySelectorAll('[data-field-family]')) {
      if (d.open) state.open.add(d.dataset.fieldFamily);
      else state.open.delete(d.dataset.fieldFamily);
    }
  }
  const active = el.ownerDocument.activeElement;
  const focus = el.contains(active) && active.closest('[data-field-family]')?.dataset.fieldFamily;
  const focusField = focus && active.closest('[data-hub-field]')?.dataset.hubField;
  const top = el.scrollTop;
  el.innerHTML = hubHtml(h, run);
  for (const d of el.querySelectorAll('[data-field-family]')) {
    const key = d.dataset.fieldFamily;
    d.open = state.open.has(key);
    if (key === focus) {
      const control = focusField ? [...d.querySelectorAll('[data-hub-field]')].find(b => b.dataset.hubField === focusField) : d.querySelector('summary');
      control?.focus({ preventScroll: true });
      el.scrollTop = top;
    }
  }
  fitSplit(el, HUB_SPLIT);   // two columns once the host holds both (measured on the host: the hub's own one-column cap would hold it narrow; W6 review)
  const fields = el.querySelector('.ext-hub-fields'); if (fields) fitSplit(fields, FIELDS_BAR_MIN);   // too narrow for a bar beside the counts: the bar goes, the counts stay
  el.querySelector('#ext-hub-fill')?.addEventListener('click', e => on.fill(e.currentTarget));
  el.querySelector('#ext-hub-review')?.addEventListener('click', () => on.review());
  el.querySelector('#ext-hub-clean')?.addEventListener('click', () => on.clean());
  el.querySelectorAll('[data-hub-field]').forEach(r => r.addEventListener('click', () => on.field(r.dataset.hubField)));
  el.querySelectorAll('[data-hub-study]').forEach(r => r.addEventListener('click', () => on.study(r.dataset.hubStudy, r.dataset.hubAt || '')));
  el.querySelectorAll('[data-hub-left]').forEach(b => b.addEventListener('click', () => {
    const kind = b.dataset.hubLeft, first = kind === 'person-check' || kind === 'patients' ? null : leftStudy(h, run, kind);
    if (kind === 'person-check' || kind === 'patients') on.left?.(kind, b.dataset.hubList || ''); else if (first) on.study(first.id, (kind === 'cells' ? first.firstEmpty || first.firstPending : first.at || first.firstUnsettled) || '');
  }));
  el.querySelectorAll('[data-hub-values]').forEach(b => b.onclick = () => on.values?.(b.dataset.hubValues));
  el.querySelectorAll('[data-hub-issue]').forEach(b => b.onclick = () => on.issue(b.dataset.hubIssue));
  el.querySelectorAll('[data-hub-paper]').forEach(b => b.onclick = () => on.paper(b.dataset.hubPaper));
  wirePagedLists(el, () => renderHub(el, h, run, on));
}
