// One patient in several reports (docs/Patient_Reports_2026-12.md, work queue row 94): a row's More joins it with another report's row as
// one patient, or takes it out of its case; the panel under the table shows each case's reports side by side where their values differ,
// and the value the analyses use. Joining and leaving are one step of Undo, offered back at once.
import { store$get as get, store$update as update } from "../boot.mjs";
import { lib_text$esc as esc, lib_text$shownLabel as shownLabel } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { recordsById } from '../lib/record-index.mjs';
import { lib_patient_cases$hasCases as hasCases, lib_patient_cases$casesOf as casesOf, lib_patient_cases$rowsOf as rowsOf, lib_patient_cases$META as META } from "../boot.mjs";
import { setCase, leaveCase, caseOfRow, disagreementsOf, decideCase } from '../lib/patient-cases-edit.mjs';
import { lookAlikesOf, lookAlikeWhy, markNotSame, pairKey, notSameOf } from '../lib/patient-lookalikes.mjs';
import { lib_cells$valueOf as valueOf } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_dialog$ask as ask } from "../boot.mjs";
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';

const nameOf = (s, r, byId = recordsById(s)) => {
  const study = r.study_id ? byId.get(r.study_id)?.label : null, own = shownLabel(r.label || r.id);
  // a row's label usually starts with its study's ("Kobayashi 2013 · case 2"): the study is named once
  return !study || own.startsWith(study) ? own : `${study}, ${own}`;
};

/** Rows another report could share with `row`: a row of another study (or none) that is in no case. */
export function joinCandidates(s, row) {
  return rowsOf(s).filter(r => r.id !== row.id && (r.case == null || r.case === '')
    && (!row.study_id || !r.study_id || String(r.study_id) !== String(row.study_id)));
}

/** Joins `rowIds` as one patient with `certainty` (into the case `into` when one of them is in it), as one step of Undo; answers the case id or throws with the reason. */
export function joinRows(rowIds, certainty, after = () => {}, into = null) {
  const point = undoPoint();
  let id = null, error = null;
  // `into`: the case one of the rows is in already, which the others join
  const ids = into == null ? rowIds : rowIds.filter(r => String(rowsOf(get()).find(x => x.id === r)?.case ?? '') !== String(into));
  update(s => { try { id = setCase(s, ids, { ...(into != null ? { id: String(into) } : {}), certainty, basis: certainty === 'Confirmed' ? 'Stated in a report' : 'Matching details' }); } catch (e) { error = e; } return s; });
  if (error) { offerUndo(point, ''); throw error; }
  after();
  offerUndo(point, `Joined ${rowIds.length} reports as one patient`, after);
  return id;
}

/** The row's More items: Join with another report, or Not the same patient for a row already in a case. */
export function caseItems(anchor, rowId, after, say = null) {
  const s = get(), row = rowsOf(s).find(r => r.id === rowId);
  if (!row || String(row.id).includes(':')) return [];
  const kase = caseOfRow(s, rowId);
  if (kase) return [{ label: 'Not the same patient', run: () => {
    const point = undoPoint(); update(st => { leaveCase(st, rowId); return st; }); after();
    offerUndo(point, `${row.label || row.id} counted on its own`, after);
  } }];
  // the rows may be drawn again while the first menu is open (a column scroll): each next menu opens at the row's More as drawn now
  const at = () => { const b = globalThis.document?.querySelector(`[data-row-more="${globalThis.CSS?.escape ? CSS.escape(rowId) : rowId}"]`); return b?.isConnected ? b : anchor; };
  const byId = recordsById(s), others = joinCandidates(s, row);
  if (!others.length) return [];
  return [{ label: 'Same patient as…', run: () => showMenu(at(), others.map(o => ({ label: nameOf(s, o, byId), run: () =>
    showMenu(at(), ['Confirmed', 'Possible'].map(c => ({ label: c, run: () => {
      try { joinRows([row.id, o.id], c, after); } catch (e) { say?.(`Not joined: ${e.message}`); }
    } })), { align: 'end' }) })), { align: 'end' }) }];
}

const slug = v => String(v).replace(/[^A-Za-z0-9_.-]+/g, '-');
const pickAttrs = (c, colId, m) => `data-case-pick="${esc(c.id)}" data-col="${esc(colId)}" data-row="${esc(m.id)}"`;

/** One case: its reports, certainty and what is counted, and the columns where its reports differ, side by side. */
function caseSection(s, c, cols, chosen, byId) {
  const members = c.members;
  // every column the reports fill differently, a Possible case's too (only a counted case has a value the analyses use)
  const own = cols.filter(col => !META.has(col.id) && new Set(members.map(m => String(m[col.id] ?? '').trim().toLowerCase()).filter(Boolean)).size > 1);
  const head = `<tr><th>Column</th>${members.map(m => `<th>${esc(nameOf(s, m, byId))}</th>`).join('')}<th>Used</th></tr>`;
  const rows = own.map(col => {
    const d = chosen.get(col.id);
    return `<tr><td>${esc(col.name || col.id)}</td>${members.map(m => {
      const v = String(m[col.id] ?? '').trim(), used = d && String(d.chosen.row) === String(m.id);
      // in a counted case a value is pressed to use it for the patient, with a reason
      const inner = c.counted && v && !used ? `<button type="button" class="ipd-case-pick" ${pickAttrs(c, col.id, m)} aria-label="Use ${esc(v)} from ${esc(nameOf(s, m, byId))} for ${esc(col.name || col.id)}">${esc(v)}</button>` : esc(v);
      return `<td${used ? ' class="ipd-case-used"' : ''}>${inner}</td>`;
    }).join('')}<td${d?.by === 'decision' ? ` title="${esc(c.decisions?.[col.id]?.reason || '')}"` : ''}>${!d ? 'Each row' : d.by === 'decision' ? 'Decision' : esc(d.rule || 'Latest report')}</td></tr>`;
  }).join('');
  const title = members.map(m => nameOf(s, m, byId)).join(' and ');
  return `<section class="ipd-case" data-case="${esc(c.id)}">
    ${uiBar({ kind: 'head', label: title, id: `ipd-case-head-${slug(c.id)}`, lead: { title, level: 'h3' },
      message: { text: `${c.certainty || 'Possible'}${c.counted ? ', counted once' : ', counted apart until confirmed'}${own.length ? '' : ', no values differ'}` },
      actions: c.counted ? [] : [{ id: `ipd-case-confirm-${slug(c.id)}`, label: 'Confirm', role: 'secondary', attrs: { 'data-case-confirm': c.id } }] })}
    ${own.length ? `<div class="ui-table-region"><table class="ipd-case-table"><colgroup><col class="ipd-case-col">${members.map(() => '<col>').join('')}<col class="ipd-case-rule"></colgroup><thead>${head}</thead><tbody>${rows}</tbody></table></div>` : ''}
  </section>`;
}

// the look-alike pairs of the last draw, kept while the rows, the columns and the "two patients" list are the same objects
let likeMemo = null;
export const likesOf = (s, cols) => {
  const key = [rowsOf(s), cols, notSameOf(s)];
  if (!likeMemo || likeMemo.key.some((k, i) => k !== key[i])) likeMemo = { key, pairs: lookAlikesOf(s, cols) };
  return likeMemo.pairs;
};

/** One look-alike pair: the two rows, how many columns agree, the ones that differ, and Same patient or Two patients. */
function likeSection(s, p, cols, byId) {
  const [a, b] = p.rows.map(id => rowsOf(s).find(r => String(r.id) === String(id)));
  const title = `${nameOf(s, a, byId)} and ${nameOf(s, b, byId)}`, key = pairKey(a.id, b.id), name = id => cols.find(c => c.id === id)?.name || id;
  const rows = p.differ.map(id => `<tr><td>${esc(name(id))}</td><td>${esc(a[id] ?? '')}</td><td>${esc(b[id] ?? '')}</td></tr>`).join('');
  // why they may be one patient, from the stored study and patient values only: where and when, what agrees, each follow-up
  const why = lookAlikeWhy(p, a, b, cols, { studyColumns: (s.templates || []).flatMap(t => t?.columns || []),
    studyValue: (study, column) => { const v = study ? valueOf(s, { study, column }) : null; return v && !v.missing ? (v.value ?? v.reported) : null; },
    recordOf: study => byId.get(study) || null });
  const lower = w => w[0].toLowerCase() + w.slice(1);
  const lines = [why.where.map((w, i) => i ? lower(w) : w).join(', '), [why.same.length ? `Same: ${why.same.join(', ')}.` : '', why.followUp ? `${why.followUp}.` : ''].filter(Boolean).join(' ')].filter(Boolean);
  return `<section class="ipd-case" data-like="${esc(key)}">
    ${uiBar({ kind: 'head', label: title, id: `ipd-like-head-${slug(key)}`, lead: { title, level: 'h3' },
      message: { text: `${p.agree.length} of ${p.agree.length + p.differ.length} columns agree` },
      actions: [{ id: `ipd-like-same-${slug(key)}`, label: 'Same patient', role: 'secondary', menu: true, attrs: { 'data-like-same': key } },
        { id: `ipd-like-two-${slug(key)}`, label: 'Two patients', role: 'secondary', attrs: { 'data-like-two': key } }] })}
    ${lines.length ? `<div class="ipd-like-why">${lines.map(l => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
    ${rows ? `<div class="ui-table-region"><table class="ipd-case-table"><colgroup><col class="ipd-case-col"><col><col></colgroup><thead><tr><th>Differs</th><th>${esc(nameOf(s, a, byId))}</th><th>${esc(nameOf(s, b, byId))}</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
  </section>`;
}

/** A look-alike pair's section for the Details pane (Patients › Look-alikes): the same section as the panel's, wired by wireCases. */
export const likePairHtml = (s, p, cols) => likeSection(s, p, cols, recordsById(s));

/** The panels: Patients in several reports (each case) and Look-alike patients (pairs that may be one patient). Empty with neither. */
export function casesPanel(s, open = false, cols = [], likesOpen = false) {
  const byId = recordsById(s), likes = likesOf(s, cols);
  let html = '';
  if (hasCases(s)) {
    const chosen = new Map(); for (const d of disagreementsOf(s)) chosen.set(`${d.case}\u0000${d.column}`, d);
    const cases = casesOf(s), body = cases.map(c => caseSection(s, c, cols, { get: col => chosen.get(`${c.id}\u0000${col}`) }, byId)).join('');
    html += `<div class="panel">${disclosure({ id: 'ipd-cases', title: 'Patients in several reports', count: cases.length, open, body })}</div>`;
  }
  if (likes.length) html += `<div class="panel">${disclosure({ id: 'ipd-lookalikes', title: 'Look-alike patients', count: likes.length, open: likesOpen,
    body: likes.map(p => likeSection(s, p, cols, byId)).join('') })}</div>`;
  return html;
}

/** Wires the panels' controls; `after` redraws the page, `say` speaks a line. */
export function wireCases(el, after, say = null) {
  const once = (text, go) => { const point = undoPoint(); let error = null; update(st => { try { go(st); } catch (e) { error = e; } return st; });
    if (error) { offerUndo(point, ''); say?.(`Not changed: ${error.message}`); return; } after(); offerUndo(point, text, after); };
  el.querySelectorAll('[data-case-pick]').forEach(b => b.onclick = async () => {
    const reason = await ask(`${b.getAttribute('aria-label')}?`, { placeholder: 'Reason', confirm: 'Use this value' });
    if (!reason?.trim()) return;
    once(`Used ${b.textContent} for the patient`, st => decideCase(st, b.dataset.casePick, b.dataset.col, b.dataset.row, reason.trim()));
  });
  el.querySelectorAll('[data-case-confirm]').forEach(b => b.onclick = () =>
    once('Confirmed as one patient', st => setCase(st, [], { id: b.dataset.caseConfirm, certainty: 'Confirmed' })));
  el.querySelectorAll('[data-like-same]').forEach(b => b.onclick = () => showMenu(b, ['Confirmed', 'Possible'].map(c => ({ label: c, run: () => {
    try { joinRows(b.dataset.likeSame.split('|'), c, after); } catch (e) { say?.(`Not joined: ${e.message}`); }
  } })), { align: 'end' }));
  el.querySelectorAll('[data-like-two]').forEach(b => b.onclick = () => {
    const [x, y] = b.dataset.likeTwo.split('|');
    once('Marked as two patients', st => markNotSame(st, x, y));
  });
}
