// Follow-up questions for the most recent completed answer. A greeting needs no project backlog scan.
import { lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { templateById } from './templates.mjs';
import { lib_assist_menu$pageHelp as pageHelp } from "../boot.mjs";
import { isGreeting } from './chat-titles.mjs';
import { askLabel } from './chat-home.mjs';
import { unresolved } from './progress.mjs';
import { nextResearchActions } from './research-workflow.mjs';

export const FOLLOW_UPS_MAX = 3;

// the page a tool reads or an op writes; a tool that is not about one page (the project, the web) names none
const TOOL_VIEW = {
  screening_status: 'screening', screening_record: 'screening', similar_records: 'screening', adjudication_queue: 'screening',
  cell_context: 'extraction', missed_values: 'extraction', propose_value: 'extraction', propose_cell: 'extraction',
  appraisal_status: 'appraisal', analysis_inputs: 'analysis', analysis_result: 'analysis', analysis_readiness: 'analysis', propose_analysis: 'analysis', kaplan_meier: 'analysis',
  manuscript_outline: 'manuscript', manuscript_read: 'manuscript', check_manuscript: 'manuscript', check_citations: 'manuscript', audit_claims: 'manuscript', propose_manuscript_update: 'manuscript',
  query_library: 'library', inspect_records: 'library', retraction_status: 'library', open_access_status: 'library',
  search_history: 'search', translate_query: 'search', report_status: 'reporting', list_submissions: 'submissions', propose_submission: 'submissions',
  list_outputs: 'outputs', propose_output: 'outputs',
};
const OP_VIEW = {
  screen: 'screening', label: 'screening', assign_screening: 'screening', add_field: 'extraction', set_arms: 'extraction', appraise: 'appraisal',
  set_outcome: 'analysis', edit_paragraph: 'manuscript', insert_paragraph: 'manuscript', insert_manuscript_output: 'manuscript',
  set_protocol: 'protocol', add_criterion: 'protocol', edit_criterion: 'protocol', set_target_journal: 'submissions', set_report_item: 'reporting',
  set_search_query: 'search', run_search: 'search', add_task: 'tasks', update_task: 'tasks', create_project_note: 'notes',
};
const argsOf = s => { try { const a = typeof s.args === 'string' ? JSON.parse(s.args || '{}') : s.args || {}; return a && typeof a === 'object' ? a : {}; } catch { return {}; } };

/** The pages an answer worked in, in the order it first touched them. */
export function touchedViews(turn) {
  const out = [];
  const add = v => { if (v && !out.includes(v)) out.push(v); };
  for (const s of turn?.steps || []) {
    const a = argsOf(s);
    if (s.name === 'open_page') add(a.page);
    else if (s.name === 'propose_changes') for (const c of Array.isArray(a.changes) ? a.changes : []) add(OP_VIEW[c?.op]);
    else add(TOOL_VIEW[s.name]);
  }
  for (const b of turn?.blocks || []) if (b.type === 'written') add(b.view || 'manuscript');
  return out;
}

// Free-text questions can have no tool trail. Match research vocabulary only when it identifies a page.
const topics = {
  extraction: /\b(extract(?:ion|ed)?|empty (?:cells|fields)|missing values)\b/i,
  library: /\b(library|full[- ]texts?|duplicates?)\b/i,
  screening: /\b(screen(?:ing|ed)?|adjudicat(?:e|ion))\b/i,
  appraisal: /\b(risk of bias|apprais(?:e|al)|rob 2)\b/i,
  reporting: /\b(prisma|reporting counts?)\b/i,
  manuscript: /\b(manuscript|paragraphs?|citations?)\b/i,
  analysis: /\b(meta-analysis|heterogeneity|pooled estimates?)\b/i,
  submissions: /\b(submission|target journal)\b/i,
};
const normalize = text => String(text || '').trim().toLowerCase().replace(/[.!?]+$/, '').trim();

function stepQuestion(item, paper, state) {
  if (item.kind === 'reporting') return 'Which PRISMA counts still need checking?';
  if (!item.paperId) return askLabel(item);
  const name = paper?.label || paper?.title;
  if (!name) return askLabel(item);
  if (item.kind === 'full_text') return `Can you find the full text for ${name}?`;
  if (item.kind === 'fill' || item.kind === 'complete') {
    const table = templateById(item.templateId, state);
    return `Which fields are missing for ${name}${table?.name ? ' in ' + table.name : ''}?`;
  }
  return askLabel(item);
}

/** Suggestions for the latest answer. Only a project-wide question can draw from the whole backlog. */
export function followUps({ turn, question = '', state = {}, views = [], currentView, history = [], iconOf = () => 'draft-question', open, next } = {}) {
  const available = new Set(views), asked = new Set([...history, question].map(normalize)), rows = [];
  function add(ask, view, symbol) {
    if (!ask || asked.has(normalize(ask)) || rows.length >= FOLLOW_UPS_MAX) return;
    asked.add(normalize(ask));
    rows.push({ label: ask, ask, icon: symbol || iconOf(view) || 'draft-question', view });
  }
  const touched = touchedViews(turn).filter(v => available.has(v));
  if (!touched.length && (isGreeting(question) || /^(?:what can you do|how can you help)(?: me)?[?!.]*$/i.test(question.trim()))) {
    if (/^(?:hi\b|hey\b|hello\b|hiya\b|yo\b|good (?:morning|afternoon|evening)|merhaba\b|selam\b|what can|how can)/i.test(question.trim())) {
      add('Summarize this project', 'overview', 'manuscript');
      const pageQuestion = currentView !== 'overview' && available.has(currentView) && pageHelp(currentView).asks.find(q => /\?$/.test(q) && !/this |here|should I do next/i.test(q));
      add(pageQuestion || 'What needs attention?', pageQuestion ? currentView : 'overview', pageQuestion ? undefined : 'tasks');
    }
    return rows;
  }

  if (turn?.proposals?.length) add('What would the proposed changes affect?', touched[0] || 'overview');
  if (turn?.cites?.length) add('Which sources support the main finding?', 'library');
  if (turn?.blocks?.some(b => b.type === 'output' && b.spec?.chart)) add('What pattern does this chart show?', 'outputs');
  else if (turn?.blocks?.some(b => b.type === 'table' && b.rows?.length)) add('Which rows stand out in this table?', 'datasets');
  const related = [...new Set([...touched, ...Object.keys(topics).filter(v => available.has(v) && topics[v].test(question))])];
  const projectWide = /\b(project (?:status|overview|priorities)|what (?:should (?:I|we) do next|needs attention)|summarize (?:this|the) project)\b/i.test(question);
  if (!related.length && !projectWide) return rows;
  const findings = open ?? unresolved(state), steps = next ?? nextResearchActions(state);
  const items = [...findings.filter(u => u.severity === 'block'), ...steps.map(a => ({ ...a, step: true })), ...findings.filter(u => u.severity !== 'block')];
  const paperIds = new Set((turn?.steps || []).map(step => { const a = argsOf(step); return a.paperId || a.paper_id; }).filter(Boolean));
  const papers = steps.some(item => item.paperId) ? new Map((state.papers || []).map(p => [p.id, p])) : new Map();
  const pages = projectWide ? [...new Set([...related, ...items.map(item => item.view)])] : related;
  for (const view of pages) {
    if (!available.has(view) || rows.length >= FOLLOW_UPS_MAX) continue;
    for (const item of items) {
      if (item.view !== view || (item.kind === 'proposals' && turn?.proposals?.length)) continue;
      const paper = papers.get(item.paperId);
      if (!projectWide && item.paperId && !paperIds.has(item.paperId)) {
        if (![paper?.label, paper?.title].some(name => name && normalize(question).includes(normalize(name)))) continue;
      }
      const before = rows.length;
      add(item.step ? stepQuestion(item, paper, state) : askLabel(item), view);
      if (rows.length > before) break;
    }
  }
  return rows;
}

/** The rows under answer i, as the home's rows (one button each, led by the page's icon), plain, the icons on the answer's edge; '' when none. */
export function followUpsHtml(rows, i, { disabled = false } = {}) {
  if (!rows.length) return '';
  return `<section class="assist-followups" data-followups="${i}" aria-label="Suggested questions"><h3 class="assist-home-label">Suggested questions</h3>`
    + uiList({ label: 'Suggested questions', cls: 'assist-followup-list', plain: true,
    rows: rows.map(r => uiRow({ cls: 'assist-followup-row', main: { html: `<button type="button" class="assist-home-act" data-sugg="${esc(r.ask)}"${disabled ? ' disabled' : ''}>${icon(r.icon, { size: 16 })}<span>${esc(r.label)}</span>${icon('chevron-right', { size: 12 })}</button>` } })) }) + '</section>';
}
