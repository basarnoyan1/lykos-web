// The GRADE summary of findings table, in the form the handbook prescribes:
// the question above, one row per outcome — anticipated absolute effects,
// relative effect, participants and studies, certainty with its reasons as
// lettered footnotes — and the grade definitions beneath. Built only from
// what the certainty view holds; a blank cell stays blank.
import { certainty, downgrades, explanationText, DESIGNS, DOWNGRADE, UPGRADE, UPGRADE_RATINGS } from './grade.mjs';

// Counted, not typed (data structure design step 7, 5 Dec 2026): an outcome may name the population its body of evidence is, as a query
// over the data (`population: { from: 'patients', where: 'Strategy in A|B' }`); its studies and participants are then counted from the
// data each time, and the typed fields are what a Lykos without this reads. The counter is the query layer's (lib/project-query.mjs
// registers it), so this file stays free of it; without it, or when the query cannot run, the typed counts stand.
let populationCounter = null;
export const registerPopulationCounter = fn => { populationCounter = fn; };
/** An outcome's { studies, participants } as text: counted from its population when it names one, else as typed; `counted` says which. */
export function gradeCounts(s, o) {
  if (o?.population && populationCounter) {
    let problem;
    try { const c = populationCounter(s, o.population); if (c) return { studies: String(c.studies), participants: String(c.participants), counted: true }; problem = 'its population has no rows'; }
    catch (e) { problem = String(e?.message || e); }
    // never silent: the typed counts stand, and the reason goes with them (gradeTable's problems, the certainty source's notes)
    return { studies: o?.studies ?? '', participants: o?.participants ?? '', counted: false, problem: `${o.name || 'An outcome'}: counts as typed, the population could not be counted (${problem})` };
  }
  return { studies: o?.studies ?? '', participants: o?.participants ?? '', counted: false };
}

/** One label for a GRADE footnote in the table, manuscript and exports: a through z, then aa, ab, … */
export function footnoteLabel(index) {
  let label = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) label = String.fromCharCode(97 + (n - 1) % 26) + label;
  return label;
}

export function summaryOfFindings(s) {
  const p = s.protocol || {}; const pico = p.pico || {};
  const outcomes = s.grade || [];
  const notes = [], marksByText = new Map();
  const note = text => {
    if (!marksByText.has(text)) { marksByText.set(text, footnoteLabel(notes.length)); notes.push(text); }
    return marksByText.get(text);
  };
  const problems = [];
  const rows = outcomes.map(o0 => {
    const n = gradeCounts(s, o0), o = { ...o0, studies: n.studies, participants: n.participants }, c = certainty(o0);
    if (n.problem) problems.push(n.problem);
    // A written explanation for a domain is its footnote; without one the
    // footnote says only what was downgraded, as before.
    const marks = c.overridden ? (o.overrideReason ? [note(o.overrideReason)] : [])
      : downgrades(o).map(d => note(explanationText(o.explanations?.[d.id]).trim() || `Downgraded for ${d.reason}.`));
    return {
      outcome: o.name || '', comparator: o.comparatorRisk || '', intervention: o.absolute || '',
      relative: o.effect || '', participants: [o.participants, o.studies].some(Boolean) ? `${o.participants || '—'} (${o.studies || '—'} studies)` : '',
      certainty: c.final, marks: marks.join(','), comment: o.comment || '',
    };
  });
  return {
    title: p.title || s.paper?.title || 'Summary of findings',
    question: [['Patient or population', pico.population || ''], ['Setting', p.setting || ''], ['Intervention', pico.intervention || ''], ['Comparison', pico.comparator || '']],
    columns: ['Outcomes', 'Risk with comparator', 'Risk with intervention', 'Relative effect (95% CI)', '№ of participants (studies)', 'Certainty of the evidence (GRADE)', 'Comments'],
    rows, notes, problems,
  };
}

const GRADE_TEXT = [
  'GRADE Working Group grades of evidence.',
  'High certainty: we are very confident that the true effect lies close to that of the estimate of the effect.',
  'Moderate certainty: we are moderately confident in the effect estimate; the true effect is likely to be close to the estimate, but there is a possibility that it is substantially different.',
  'Low certainty: our confidence in the effect estimate is limited; the true effect may be substantially different from the estimate.',
  'Very low certainty: we have very little confidence in the effect estimate; the true effect is likely to be substantially different from the estimate.',
];

const cell = (r, i) => [r.outcome, r.comparator, r.intervention, r.relative, r.participants, `${r.certainty}${r.marks ? ` ${r.marks}` : ''}`, r.comment][i];

export function toMarkdown(sof) {
  const out = [`# Summary of findings — ${sof.title}`, ''];
  for (const [k, v] of sof.question) if (v) out.push(`**${k}:** ${v}  `);
  out.push('', `| ${sof.columns.join(' | ')} |`, `| ${sof.columns.map(() => '---').join(' | ')} |`);
  for (const r of sof.rows) out.push(`| ${sof.columns.map((_, i) => String(cell(r, i)).replace(/\|/g, '\\|')).join(' | ')} |`);
  out.push('');
  sof.notes.forEach((n, i) => out.push(`${footnoteLabel(i)}. ${n}`));
  out.push('', ...GRADE_TEXT);
  return out.join('\n');
}

/** Blocks for the Word writer: paragraphs and one table block. */
export function toBlocks(sof) {
  let n = 0; const id = () => `g${++n}`;
  const b = [{ id: id(), type: 'title', text: `Summary of findings: ${sof.title}` }];
  for (const [k, v] of sof.question) if (v) b.push({ id: id(), type: 'p', text: `${k}: ${v}` });
  b.push({ id: id(), type: 'table', header: true, rows: [sof.columns, ...sof.rows.map(r => sof.columns.map((_, i) => String(cell(r, i))))] });
  sof.notes.forEach((t, i) => b.push({ id: id(), type: 'p', text: `${footnoteLabel(i)}. ${t}` }));
  GRADE_TEXT.forEach(t => b.push({ id: id(), type: 'p', text: t }));
  return b;
}

// ---- the GRADE table in a journal's layout (Batch 13 item 1; plan §4.15e) -------------------------------------------
// One row per outcome: Outcome | Studies (patients) | Study design | the five downgrading domains, each a bold judgement
// with its explanation under it | Upgrading factors | Certainty as ⊕ symbols with the level | Summary of findings.
// An explanation is the row's own (`explanations[domain]`, as the Certainty page edits them); a row imported before the
// field existed carries them in `comment`, one "Domain: text" line each, which is read as the fallback.
export const CERTAINTY_SYMBOLS = Object.freeze({ High: '⊕⊕⊕⊕', Moderate: '⊕⊕⊕○', Low: '⊕⊕○○', 'Very low': '⊕○○○' });
export const GRADE_COLUMNS = Object.freeze(['Outcome', 'Studies (patients)', 'Study design', 'Risk of bias', 'Inconsistency', 'Indirectness', 'Imprecision', 'Publication bias', 'Upgrading factors', 'Certainty', 'Summary of findings']);
const WORD = { none: 'Not serious', serious: 'Serious', veryserious: 'Very serious' };
const PUBLICATION_WORD = { none: 'Undetected', serious: 'Suspected', veryserious: 'Strongly suspected' };
const COMMENT_HEADS = { rob: ['Risk of bias', 'Rob'], inconsistency: ['Inconsistency'], indirectness: ['Indirectness'], imprecision: ['Imprecision'], publication: ['Publication bias', 'Other', 'Other considerations'], upgrading: ['Upgrading', 'Upgrade', 'Large effect'] };

/** A domain's explanation: the row's field, else the "Domain: text" line of its comment, else ''. */
export function explanationFor(o, id) {
  const own = explanationText(o?.explanations?.[id]).trim();
  if (own) return own;
  const heads = (COMMENT_HEADS[id] || []).map(h => h.toLowerCase());
  for (const line of String(o?.comment || '').split('\n')) {
    const m = /^([^:]{1,40}):\s*(.+)$/.exec(line.trim());
    if (m && heads.includes(m[1].trim().toLowerCase())) return m[2].trim();
  }
  return '';
}
const judgementWord = (o, d) => o.notAssessed?.[d.id] && !o.ratings?.[d.id] ? 'Not assessed' : (d.id === 'publication' ? PUBLICATION_WORD : WORD)[o.ratings?.[d.id]] || (d.id === 'publication' ? PUBLICATION_WORD.none : WORD.none);
function upgradingWord(o, c) {
  if (c.start === 'High') return 'Not applicable';
  const applied = c.canUpgrade ? UPGRADE.filter(u => (UPGRADE_RATINGS.find(r => r.value === o.ratings?.[u.id])?.steps || 0) > 0)
    .map(u => `${u.label} (${UPGRADE_RATINGS.find(r => r.value === o.ratings[u.id]).label})`) : [];
  return applied.length ? applied.join('; ') : 'Not applied';
}
const countsText = o => ([o.studies, o.participants].some(Boolean) ? `${o.studies || '—'}${o.participants ? ` (${o.participants})` : ''}` : '');
const designText = o => o.designText || DESIGNS.find(d => d.id === o.design)?.label || DESIGNS[1].label;
/** An outcome's result as stored: its summary of findings line, else its events, relative and absolute effect; '' with none. (Certainty's Effect column, the GRADE table.) */
export const effectText = o => String(o?.summary || '').trim() || [o?.events?.intervention && o?.events?.comparator ? `${o.events.intervention} vs ${o.events.comparator}` : '', o?.effect, o?.absolute].filter(Boolean).join('; ');
/** An outcome's { studies, participants } as words: "12 patients, 11 studies"; '' with neither. */
export const countsWords = ({ studies, participants }) => [participants !== '' && participants != null ? `${participants} ${Number(participants) === 1 ? 'patient' : 'patients'}` : '',
  studies !== '' && studies != null ? `${studies} ${Number(studies) === 1 ? 'study' : 'studies'}` : ''].filter(Boolean).join(', ');
const summaryText = o => effectText(o) || String(o.comment || '').split('\n')[0] || '';

/** The table: `{ title, comparison, columns, rows: [{ outcome, studies, design, domains: [{ id, label, judgement, explanation }], upgrading, certainty: { level, symbols }, summary }] }`. */
export function gradeTable(s) {
  const p = s.protocol || {}, pico = p.pico || {}, problems = [];
  const rows = (s.grade || []).map(o => {
    const c = certainty(o), n = gradeCounts(s, o);
    if (n.problem) problems.push(n.problem);
    return { outcome: o.name || '', studies: countsText(n), design: designText(o),
      domains: DOWNGRADE.map(d => ({ id: d.id, label: d.label, judgement: judgementWord(o, d), explanation: explanationFor(o, d.id) })),
      upgrading: { judgement: upgradingWord(o, c), explanation: explanationFor(o, 'upgrading') },
      certainty: { level: c.final, symbols: CERTAINTY_SYMBOLS[c.final] || '', explanation: c.overridden ? o.overrideReason || '' : '' },
      summary: summaryText(o) };
  });
  const comparison = pico.intervention && pico.comparator ? `${pico.intervention} compared with ${pico.comparator}${pico.population ? ` in ${pico.population}` : ''}` : '';
  return { title: p.title || s.paper?.title || 'GRADE certainty of evidence', comparison, columns: [...GRADE_COLUMNS], rows, problems };
}
const SYMBOL_KEY = 'Certainty: ⊕⊕⊕⊕ high, ⊕⊕⊕○ moderate, ⊕⊕○○ low, ⊕○○○ very low.';
/** Each cell as [bold line, lines under it], in column order. */
const gradeCells = r => [[r.outcome, ''], [r.studies, ''], [r.design, ''], ...r.domains.map(d => [d.judgement, d.explanation]),
  [r.upgrading.judgement, r.upgrading.explanation], [r.certainty.symbols, [r.certainty.level, r.certainty.explanation].filter(Boolean).join('\n')], [r.summary, '']];

export function gradeTableMarkdown(t) {
  const md = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
  const out = [`# GRADE certainty of evidence — ${t.title}`, ''];
  if (t.comparison) out.push(`**Comparison:** ${t.comparison}`, '');
  out.push(`| ${t.columns.join(' | ')} |`, `| ${t.columns.map(() => '---').join(' | ')} |`);
  for (const r of t.rows) out.push(`| ${gradeCells(r).map(([head, under], i) => (i >= 3 && i <= 8 && head ? `**${md(head)}**` : md(head)) + (under ? `<br>${md(under)}` : '')).join(' | ')} |`);
  out.push('', SYMBOL_KEY, '', ...GRADE_TEXT);
  return out.join('\n');
}
/** Blocks for the Word writer: a landscape table with rules only, the judgement bold and its explanation under it. */
export function gradeTableBlocks(t) {
  let n = 0; const id = () => `gt${++n}`;
  const b = [{ id: id(), type: 'title', text: `GRADE certainty of evidence: ${t.title}` }];
  if (t.comparison) b.push({ id: id(), type: 'p', text: `Comparison: ${t.comparison}` });
  const rows = [t.columns, ...t.rows.map(r => gradeCells(r).map(([head, under], i) => ({ runs: [{ t: head, b: i >= 3 && i <= 8 }, ...(under ? [{ t: `\n${under}` }] : [])] })))];
  b.push({ id: id(), type: 'table', header: true, borders: 'horizontal', sz: 8, width: 756, rows });   // 10.5 in in pt: a landscape A4 page's text width
  b.push({ id: id(), type: 'p', text: SYMBOL_KEY });
  GRADE_TEXT.forEach(text => b.push({ id: id(), type: 'p', text }));
  return b;
}
