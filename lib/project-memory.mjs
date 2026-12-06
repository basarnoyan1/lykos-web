// A derived view of the current project. Nothing is copied into a second
// persistent store: edits, decisions, and accepted evidence are searchable as
// soon as the project state changes. Draft text remains labelled as draft.
import { recordsById, notesOf } from './record-index.mjs';
import { schema$allTools as allTools } from "../boot.mjs";
import { lib_rob_review$finalAnswers as finalAnswers, lib_rob_review$STUDY as STUDY } from "../boot.mjs";
import { includedIds } from './review-ledger.mjs';
import { sweepsOf, adjudicationOf, reviewedRows, reviewsBy, reviewOfReviewer, agreementOf, isContested } from './rob-sweep.mjs';
import { lib_manuscript$hashText as hashText } from "../boot.mjs";
import { pooledInputStatus } from './analysis-inputs.mjs';
import { lib_workflow$researchType as researchType } from "../boot.mjs";
import { lib_manuscript$manuscriptFacts as manuscriptFacts, lib_manuscript$registeredLine as registeredLine } from "../boot.mjs";
import { catalogFromState } from './analysis-catalog.mjs';
import { planOpportunities, adviseOutcome, opportunitiesMarkdown } from './analysis-opportunities.mjs';
import { adviceMarkdown } from './analysis-advisor.mjs';
import { changeAdviceMarkdown } from './change-advice.mjs';
import { changeAdviceOf } from './change-advice-state.mjs';
import { checklistOf, checklistStates } from './checklist.mjs';
import { analysisRegistry } from './research-copilot.mjs';
import { lib_app_settings$settingsOf as settingsOf } from "../boot.mjs";
import { lib_ipd$DEFAULT_COLUMNS as DEFAULT_COLUMNS } from "../boot.mjs";
import { isJev } from './jev.mjs';
import { lib_search_ranking$foldSearch as foldSearch } from "../boot.mjs";
import { forms, near, slip } from './search-smart.mjs';
import { lib_submissions$listForAssistant as listForAssistant } from "../boot.mjs";
import { lib_notifications$visibleNotifications as visibleNotifications, lib_notifications$notificationTitle as notificationTitle, lib_notifications$notificationPlace as notificationPlace } from "../boot.mjs";
import { workflowContract } from './flow-blocks.mjs';
import { PROJECT_SECTIONS } from './project-sections.mjs';
import { gradeSearch, gradeLine, GRADES } from './search-grade.mjs';
import { ruleLevel } from './evidence-map.mjs';
import { overlapProposals } from './overlap-proposals.mjs';
import { scenarioView, scenarioDecisions } from './scenarios.mjs';
import { lib_screen$queue as queue } from "../boot.mjs";
import { lib_text$localDay as localDay } from "../boot.mjs";
import { lib_cells$cellsPage as cellsPage, lib_cells$cellsOf as cellRefsOf, lib_cells$addressOf as addressOf, lib_cells$valueOf as valueOf, lib_cells$cellCountOf as cellCountOf, lib_cells$loadProofs as loadProofs, lib_cells$proofOf as proofOf, lib_cells$carryLoaded as carryLoaded, lib_cells$forEachStudyProofs as forEachStudyProofs, lib_cells$ALL_PROOFS as ALL_PROOFS, lib_cells$columnsOf as columnsOf, lib_cells$patientCountOf as patientCountOf, lib_cells$patientReports as patientReports, lib_cells$patientRowEvidence as patientRowEvidence } from "../boot.mjs";

const STOP_WORDS = new Set('the this that these those what which who how why about from with have has does are can you please tell show give some paper study record project'.split(' '));
const words = text => [...new Set(foldSearch(text).match(/[\p{L}\p{N}]{3,}/gu) || [])].filter(w => !STOP_WORDS.has(w));   // folded: accents, ı and İ do not matter
const clipped = (value, limit = 500) => String(value ?? '').slice(0, limit);

function submissionsBrief(state) {
  const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const all = listForAssistant(state.submissions, today);
  return all.total ? { summary: all.summary, journals: all.items.slice(0, 3).map(a => ({ journal: a.journal, status: a.status, events: a.events.length })), more_in: 'read_project submissions' } : { summary: 'No journal attempt recorded', more_in: 'the Submission page' };
}
export function projectOverview(state) {
  const papers = state.papers || [];
  const included = papers.filter(p => (state.fulltext?.[p.id] || state.screening?.[p.id])?.decision === 'include').length;
  const analysisStatus = state.analysis ? pooledInputStatus(state) : 'none';
  return {
    research_type: researchType(state).label,
    target_journals: (state.project?.journals || []).slice(0, 10).map(j => clipped(j, 180)),
    question: clipped(state.protocol?.title || state.paper?.title || '', 250),
    records: papers.length,
    included,
    accepted_cells: cellCountOf(state),
    pending_proposals: Object.keys(state.proposals || {}).length,
    notes: (state.notes || []).length + (state.projectNotes || []).length,
    searches: (state.searches || []).length,
    patients: patientCountOf(state),
    appraised_studies: Object.keys(state.assessments || {}).length,
    certainty_outcomes: (state.grade || []).length,
    reporting_fields: Object.values(state.prisma || {}).filter(v => v !== '' && v != null).length,
    open_tasks: (state.todos || []).filter(t => !t.done).length,
    pooled_analysis: state.analysis ? analysisStatus === 'current'
      ? { status: 'current', measure: state.analysis.measure, estimate: state.analysis.estimate, lo: state.analysis.lo, hi: state.analysis.hi, k: state.analysis.k }
      : { status: analysisStatus } : null,
    manuscript_blocks: (state.manuscript?.blocks || []).length,
    ...(manuscriptFacts(state).form === 'registered' ? { manuscript_registered: registeredLine(manuscriptFacts(state)) } : {}),
    saved_analyses: analysisRegistry(state),
    // where the paper went (the Submission page): the summary line and the last three journals with their status; a question about sending
    // the paper is answered from here, not by searching the library (owner, 2026-10-22: "did we send the paper" was answered "Lykos doesn't track submissions")
    submissions: submissionsBrief(state),
  };
}

export { PROJECT_SECTIONS };

const isoDay = ms => (Number.isFinite(Number(ms)) && Number(ms) > 0 ? new Date(Number(ms)).toISOString().slice(0, 10) : String(ms || '').slice(0, 10));

/**
 * Bounded, read-only pages of project state for questions the overview cannot
 * answer. `contract: false` leaves the workflow contract out of `workflows`,
 * so its rows are the saved workflows alone; `max` (at most 200) raises the
 * page size from 30 for a caller that keeps only a few fields of each row.
 */
// the page a section read answers: offset from 0, limit 1 to max (at most 200, 30 when none), 20 when none
const pageBounds = ({ offset = 0, limit = 20, max = 30 } = {}) => ({ offset: Number.isInteger(offset) ? Math.max(0, offset) : 0,
  limit: Number.isInteger(limit) ? Math.max(1, Math.min(Math.max(1, Math.min(200, Number(max) || 30)), limit)) : 20 });

/**
 * readProjectSection for a caller that can wait: the extraction page reads its accepted cells' evidence from their proofs, so the
 * studies on the page are loaded first (lib/cells.mjs loadProofs). Every other section reads as readProjectSection does.
 */
export async function readProjectPage(state, section, opts = {}) {
  if (section === 'extraction') {
    const { offset, limit } = pageBounds(opts);
    for (const r of cellsPage(state, offset, limit)) await loadProofs(state, r.study);
  }
  return readProjectSection(state, section, opts);
}

export function readProjectSection(state, section, { offset = 0, limit = 20, max = 30, contract = true, today = localDay(), scenario = null } = {}) {
  if (!PROJECT_SECTIONS.includes(section)) throw new Error('unknown project section');
  // a protocol scenario's project (lib/scenarios.mjs scenarioView: its records, searches, criteria and decisions); an unknown one throws,
  // naming the scenarios there are
  const raw = state;
  if (scenario) state = carryLoaded(raw, scenarioView(raw, scenario));
  ({ offset, limit } = pageBounds({ offset, limit, max }));
  const page=(rows,map)=>({section,total:rows.length,offset,items:rows.slice(offset,offset+limit).map(map)});
  if (scenario && section === 'screening') {
    const at = scenarioDecisions(raw, scenario), open = { ta: new Set(queue(state, 'ta').open.map(p => p.id)), ft: new Set(queue(state, 'ft').open.map(p => p.id)) };
    const rows = (state.papers || []).map(p => {
      const ta = at('ta', p.id), ft = at('ft', p.id), to = open.ta.has(p.id) ? 'ta' : open.ft.has(p.id) ? 'ft' : '';
      const why = (to === 'ft' ? ft : ta).reask || ((to === 'ft' ? ft : ta).stale ? 'stale' : '');
      return { paper_id: p.id, label: p.label || p.title || p.id, title_abstract: ta.decision, full_text: ft.decision, source_ta: ta.source, source_ft: ft.source, to_decide: to, why };
    }).filter(r => r.title_abstract || r.full_text || r.to_decide);
    return page(rows, r => r);
  }
  // Slice before copying abstracts, runs or evidence. A page never formats
  // thousands of off-screen records merely to discard them afterwards.
  if(section==='library')return page(state.papers||[],p=>({id:p.id,label:p.label,title:p.title,authors:p.authors,year:p.year,journal:p.journal,doi:p.doi,language:p.language||p.lang||null,abstract:clipped(p.abstract,2200),pdf_attached:Boolean(p.pdf),pdf_name:p.pdfName||null}));
  // each search with its PRESS grade by rules (lib/search-grade.mjs): the grade in a line and what was found, by domain
  if(section==='searches')return page(state.searches||[],r=>{const g=gradeSearch(r,{protocol:state.protocol});
    return {source:r.source,query:r.query,at:r.at,total:r.total,retrieved:r.retrieved,status:r.status,grade:gradeLine(g),findings:g.domains.flatMap(d=>d.findings.map(f=>`${d.name}: ${GRADES[f.grade]}: ${f.text}`))};});
  if(section==='manuscript'&&manuscriptFacts(state).form==='registered'){const f=manuscriptFacts(state);return {section,total:0,offset,items:[],registered:{file:f.file,version:f.version,words:f.words,abstract_words:f.abstractWords,sections:f.sections},note:registeredLine(f)};}
  if(section==='manuscript')return page(state.manuscript?.blocks||[],b=>({id:b.id,type:b.type,text:clipText(b.text||(b.runs||[]).map(r=>r.t).join(''),2500)}));
  if(section==='extraction'){
    let total=cellCountOf(state);const items=[];
    // an accepted cell's evidence is its proof: readProjectPage loads the page's studies first (lib/cells.mjs)
    for(const r of cellsPage(state,offset,limit)){const v=valueOf(state,r);items.push({key:addressOf(r),status:'accepted',value:v?.reported,availability:v?.availability??undefined,
      evidence:proofOf(state,r).evidence.slice(0,3).map(e=>({kind:e.kind,doc_id:e.doc_id,page:e.page,quote:clipText(e.quote,300)}))});}
    for(const key in state.proposals||{}){
      if(!key.includes(':'))continue;
      const at=total++;if(at<offset||at>=offset+limit)continue;
      const v=state.proposals[key];items.push({key,status:'unaccepted proposal',value:v.value,availability:v.availability});
    }
    return {section,total,offset,items};
  }
  // the synthesis settings as rows (28 Oct 2026: read from project.json by hand before): facets with their levels and rules, every included
  // study's arms with the levels stored or, where none is stored, the levels the rules give (stored: false), the named comparisons, the
  // SWiM sheets, the forests, the overlap groups and the derived outcomes
  if(section==='synthesis')return page(synthesisRows(state),r=>r);
  if(section==='workflows'&&!contract)return page(state.workflows||[],f=>f);
  if(section==='submissions'){
    // The tracker as the person recorded it (lib/submissions.mjs): one row per journal, its events in one line, the last letter cut.
    const list=listForAssistant(state.submissions,today);
    return page(list.items,a=>{const letter=[...a.events].reverse().find(e=>e.letter)?.letter||'';
      return {id:a.id,journal:a.journal,status:a.status,elapsed_days:a.elapsed_days,chase_on:a.chase_on||'',manuscript_id:a.manuscript_id||'',file:a.file||'',
        events:a.events.map(e=>[e.word||e.kind,e.at,e.due?`due ${e.due}`:'',e.doi||''].filter(Boolean).join(' ')).join('; '),letter:clipText(letter,2000)};});
  }
  if(section==='datasets')return page(state.datasets||[],d=>({id:d.id,name:d.name,rows:(d.rows||[]).length,columns:(d.columns||[]).map(c=>c.label||c.id).join('; ').slice(0,600),
    source:[d.source?.file,d.source?.sheet].filter(Boolean).join(' / '),imported:String(d.source?.importedAt||d.at||'').slice(0,10)}));
  if(section==='proposals'){
    // The assistant's proposals waiting for a person (the ledger lib/aid.mjs keeps), newest first; accepting stays in the app.
    const ledger=[...(state.aiProposalLedger||[])].sort((a,b)=>(Number(b.at)||0)-(Number(a.at)||0));
    return page(ledger,e=>{const items=e.items||[],open=items.filter(i=>i.state==='open');
      return {id:e.id,view:e.view||'',title:e.title||'',by:e.meta||'',at:isoDay(e.at),open:open.length,items:items.length,first:clipText(open[0]?.label||items[0]?.label||'',200)};});
  }
  if(section==='notifications')return page(visibleNotifications(state),n=>({at:String(n.at||'').slice(0,16).replace('T',' '),title:notificationTitle(n),place:notificationPlace(n),tone:n.tone||'info',read:!!n.read,detail:clipText(n.detail,300)}));
  if(section==='workflows'){
    // The contract occupies only the first row, never repeated on later pages.
    // Do not construct it or copy off-page workflows just to discard them.
    const flows=state.workflows||[],items=[];
    if(offset===0){
      const settings=settingsOf(state),profiles=settings.models?.profiles?.length?settings.models.profiles:settings.ai?.provider?[{...settings.ai,id:'legacy',label:settings.ai.model||settings.ai.provider}]:[];
      items.push({...workflowContract(),customBlocks:state.workflowBlocks||[],
        models:profiles.map(p=>({id:p.id,label:p.label,model:p.model,provider:p.provider,kind:isJev(p)?'jev':'text'})),
        teams:(state.modelTeams||[]).map(t=>({id:t.id,name:t.name,leadProfileId:t.leadProfileId,members:(t.members||[]).map(m=>({id:m.id,role:m.role,profileId:m.profileId}))}))});
    }
    if(items.length<limit)items.push(...flows.slice(Math.max(0,offset-1),Math.max(0,offset-1)+limit-items.length));
    return {section,total:flows.length+1,offset,items};
  }
  const labels = ['screening', 'patient_data', 'appraisal'].includes(section)
    ? new Map((state.papers || []).map(p => [p.id, p.label || p.title || p.id])) : null;
  let rows;
  switch (section) {
    case 'protocol': rows = [{ title: state.protocol?.title || state.paper?.title || '',
      pico: state.protocol?.pico || {}, conventions: (state.templates||[]).slice(0,6).map(t=>({table:t.name,conventions:(t.conventions||[]).slice(0,8)})), criteria: state.protocol?.criteria || [],
      registration: state.paper?.registration || '', versions: (state.protocolVersions || []).map(v => ({ v: v.v, at: v.at, note: v.note })) }]; break;   // lint-cells: not a value entry (a protocol version)
    case 'screening': rows = (state.papers || []).filter(p => state.screening?.[p.id] || state.fulltext?.[p.id])
      .map(p => ({ paper_id: p.id, label: labels.get(p.id), title_abstract: state.screening?.[p.id] || null, full_text: state.fulltext?.[p.id] || null })); break;
    case 'patient_data': rows = patientReports(state).map(p => { const evidence = patientRowEvidence(state, p.id);
      return { ...p, ...(evidence !== undefined ? { evidence } : {}), study: labels.get(p.study_id) || p.study_id }; }); break;
    case 'appraisal': {
      // each study with its own instrument (appraisalByStudy), the judgements as recorded now (rob-review.mjs, the second reviewer's
      // consensus when there is one), whether it is included, and where its sweeps stand: contested judgements reviewed or not (rob-sweep.mjs).
      // It used to give every study the project's first instrument (rob2) and the raw answers, excluded studies mixed in.
      const included = new Set(includedIds(state)), tools = new Map(allTools(state).map(t => [t.id, t]));
      rows = Object.entries(state.assessments || {}).map(([paper_id, byTool]) => {
        const toolId = state.appraisalByStudy?.[paper_id] || Object.keys(byTool || {})[0] || '', tool = tools.get(toolId);
        const judgements = tool ? finalAnswers(state, paper_id, toolId, STUDY) : (byTool?.[toolId] || byTool || {});
        const swept = tool ? reviewedRows(state, paper_id, tool, sweepsOf(state, paper_id, toolId), adjudicationOf(state, paper_id, toolId)).filter(r => r.state !== 'partial') : [];
        const contested = swept.filter(isContested);
        return { paper_id, label: labels.get(paper_id), included: included.has(paper_id), instrument: tool?.name || toolId, judgements,
          ...(swept.length ? { sweeps: { judgements: swept.length, robust: swept.filter(r => r.state === 'robust').length, contested: contested.length,
            reviewed: contested.filter(r => r.review).length, open: contested.filter(r => !r.review).map(r => r.short) } } : {}),
          // other reviewers' own reviews beside it (a second model, a co-author): how many judgements each reviewed and where it differs
          ...(tool && reviewsBy(state).length ? { reviews: Object.fromEntries(reviewsBy(state).map(who => { const rev = reviewOfReviewer(state, who, paper_id, toolId), rows = swept.filter(r => rev[r.domain]);
            return [who, { reviewed: rows.length, differs: rows.filter(r => agreementOf(r, rev) === 'differs').map(r => ({ domain: r.short, recorded: r.recorded, verdict: rev[r.domain].verdict })) }]; })) } : {}) };
      }).sort((a, b) => (b.included - a.included) || String(a.label).localeCompare(String(b.label)));
      break;
    }
    // an empty registry is not "no analysis": the saved results (result tokens, scenario runs) are read with analysis_result
    case 'analysis': rows = analysisRegistry(state); if (!rows.length) rows = [{ note: 'No entries in the analysis registry. The saved results (pooled estimates, intervals, certainty) come from analysis_result {} (discover_tools {"group":"analysis"}); datasets hold result tables.' }]; break;
    // the registered protocol as submitted: what an analysis must be to be called registered; anything else is a departure or post hoc
    case 'registration': rows = registrationRows(state); break;
    // the Advisor (Analysis › Tools): what would help the review most and how each outcome is analysed, each line tagged Registered,
    // Data-driven or Proposed, post hoc, from the project as it stands
    case 'advisor': rows = advisorRows(state); break;
    case 'certainty': rows = state.grade || []; break;
    case 'reporting': rows = [
      ...Object.entries(state.prisma || {}).map(([id, value]) => ({ kind: 'prisma', id, value })),
      ...Object.entries(checklistStates(state)).map(([id, v]) => ({ kind: 'checklist', list: checklistOf(state).name, id, state: v.state, where: v.where }))]; break;
    case 'tasks': rows = state.todos || []; break;
    case 'notes': rows = [...(state.notes || []).map(n => ({ id: n.id, paper_id: n.paper, page: n.page, kind: n.kind, text: clipText(n.text, 1500) })), ...(state.projectNotes||[]).map(n=>({id:n.id,title:n.title,kind:'project_note',paper_id:n.paperId,text:clipText(n.text,4000),text_hash:hashText(n.text),truncated:n.text.length>4000,updated:n.updated}))]; break;
  }
  return { section, total: rows.length, offset, items: rows.slice(offset, offset + limit),
    ...(section === 'patient_data' ? { columns: columnsOf(state, 'patients').length ? columnsOf(state, 'patients') : DEFAULT_COLUMNS } : {}) };
}

const clipText = (value, limit) => String(value ?? '').slice(0, limit);

function registrationRows(state) {
  const r = state.registration || {}, form = r.form || '', values = r.values?.[form] || {}, plan = r.lockedPlan || null;
  const head = { registry: plan?.registry || form || null, id: state.paper?.registration || null, status: r.status || 'draft', dates: r.dates || null,
    locked: !!plan?.locked, ...(plan ? { plan_file: plan.file || null, departures_file: plan.departuresFile || null, locked_field: plan.field || null,
      recorded: plan.recordedAt || null, note: clipText(plan.note, 1500) } : {}),
    rule: plan?.locked ? 'The registered plan is locked: an analysis it does not state is a departure or post hoc, reported as such with its timing and reason; never presented as registered.'
      : 'Only what the registration states is registered; other analyses are post hoc.' };
  return [head, ...Object.entries(values).filter(([, v]) => String(v ?? '').trim()).map(([field, v]) => ({ field, text: clipText(v, 6000) }))];
}

function advisorRows(state) {
  const catalog = catalogFromState(state), plan = planOpportunities(catalog);
  // the Advisor counts extraction rows per outcome; a review whose data sit in datasets and saved analyses (Sham) shows none, which is
  // not "nothing extracted": the model is told where the data are instead of relaying an empty plan (28 Nov 2026)
  const count = x => (Array.isArray(x) ? x.length : Object.keys(x || {}).length), datasets = count(state.datasets), analyses = count(state.analysisRuns);
  // a change review's data are the rows its primary analysis pools: the Advisor's reading of them (lib/change-advice.mjs), with the
  // numbers of Explore and the cited run; an error there leaves the note below
  let change = null; try { change = changeAdviceOf(state, { registered: catalog.plan.registered }); } catch { change = null; }
  const unread = !change && !catalog.outcomes.some(o => o.rows.length) && (datasets || analyses)
    ? { part: 'limit', text: `The Advisor found no extraction rows for any outcome, but the project holds ${datasets} datasets and ${analyses} analysis runs it does not read. Do not report that nothing is extracted: read_project {"section":"datasets"} (the analysis results), {"section":"synthesis"} (the extracted arms) and query_project give the data.` } : null;
  return [...(unread ? [unread] : []), ...(catalog.plan.registered ? [{ part: 'plan', text: `The plan the advisor keeps: ${catalog.plan.source}. Anything outside it is post hoc.` }] : []),
    ...(change ? [{ part: 'change syntheses', primary: true, text: changeAdviceMarkdown(change) }] : []),
    { part: 'what would help the review most', text: opportunitiesMarkdown(plan) },
    ...catalog.outcomes.filter(o => o.rows.length).map(o => ({ o, a: adviseOutcome(catalog, o.id) })).filter(x => x.a)
      .map(({ o, a }) => ({ part: 'outcome', outcome: o.label, primary: !!o.primary, text: adviceMarkdown(a.advice) }))];
}

/**
 * The quoted text items and the first located text item of each accepted cell, read from the proofs (lib/cells.mjs): Map(cell address →
 * { quotes: [{ doc, page, quote }] (the first two text items with a quote), locator }). With a paperId only that study is loaded; without
 * one, a scan study by study that lets each go (forEachStudyProofs, named in ALL_PROOFS): run when a search is run, never at open.
 */
// the whole project's quotes, kept per state object (a new state after any edit reads them again): short search text only, so a palette
// typed into reads the proofs once, not on every key (Sham, 5 Dec 2026: the scan 1.0 s at load 17)
const quotesKept = new WeakMap();
export function projectQuotes(state, { paperId = null } = {}) {
  if (paperId != null || !state || typeof state !== 'object') return readQuotes(state, paperId);
  let q = quotesKept.get(state);
  if (!q) { quotesKept.set(state, q = readQuotes(state, null)); q.catch(() => quotesKept.delete(state)); }
  return q;
}
async function readQuotes(state, paperId) {
  const out = new Map();
  const take = refs => { for (const r of refs) {
    const ev = proofOf(state, r)?.evidence || [];
    const quotes = ev.filter(e => e.kind === 'text' && e.quote).slice(0, 2).map(e => ({ doc: e.doc_id, page: e.page, quote: clipped(e.quote, 220) }));
    const locator = ev.find(e => e.kind === 'text' && e.doc_id && e.page) || null;
    if (quotes.length || locator) out.set(addressOf(r), { quotes, locator });
  } };
  if (paperId != null) { await loadProofs(state, paperId); take(cellRefsOf(state, { study: paperId })); }
  else await forEachStudyProofs(state, ALL_PROOFS['app/src/lib/project-memory.mjs'], (_study, refs) => take(refs));
  return out;
}

function visitMemory(state, paperId, visit, quotes = null) {
  const add = (kind, id, text, extra = {}) => { if (String(text || '').trim()) visit({ kind, id, text: clipped(text), ...extra }); };
  const p = state.protocol || {};
  add('protocol', 'question', [p.title, ...Object.entries(p.pico || {}).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('; '));
  for (const c of p.criteria || []) add('criterion', String(c.id), c.text, { stage: c.stage });
  const papers=recordsById(state);
  for (const paper of (paperId ? [papers.get(paperId)].filter(Boolean) : papers.values())) {
    if (paperId && paper.id !== paperId) continue;
    add('paper', String(paper.id), [paper.title, paper.label, paper.year, paper.doi, paper.language || paper.lang, paper.journal].filter(Boolean).join('; '), { paper_id: paper.id });
    for (const [stage, decisions] of [['title_abstract', state.screening], ['full_text', state.fulltext]]) {
      const d = decisions?.[paper.id];
      if (d?.decision) add('screening_decision', `${paper.id}:${stage}`, `${paper.label || paper.id}; ${stage}: ${d.decision}${d.reason ? `; reason ${d.reason}` : ''}`, { paper_id: paper.id });
    }
  }
  for (const r of cellRefsOf(state, paperId ? { study: paperId } : {})) {
    const id = r.study;
    if (!papers.has(id) || (paperId && id !== paperId)) continue;
    const key = addressOf(r), column = key.slice(String(id).length + 1), v = valueOf(state, r) || {};
    // the quotes come from the proofs, read by projectQuotes before the search; a search handed none lists the values alone
    const q = quotes?.get(key);
    const evidence = (q?.quotes || []).map(e => `[${e.doc || id} p.${e.page} "${e.quote.replaceAll('"', "'")}"]`).join(' ');
    add('accepted_cell', key, `${papers.get(id).label || id}; ${column}: ${v.reported ?? ''}; ${v.availability || ''}${evidence ? `; evidence ${evidence}` : ''}`,
      { paper_id: id, column_id: column, locator: q?.locator || null });
  }
  for (const n of (paperId ? notesOf(state, paperId) : state.notes||[])) {
    if (paperId && n.paper !== paperId) continue;
    if (n.paper && !papers.has(n.paper)) continue;
    add('note', String(n.id), `${n.kind || 'comment'}; ${clipped(n.text, 400)}`, { paper_id: n.paper, page: n.page });
  }
  for(const n of state.projectNotes||[]) {
    if(paperId && n.paperId!==paperId)continue;
    add('project_note',String(n.id),`${n.title||''}; ${clipped(n.text,1500)}`,{paper_id:n.paperId});
  }
  if (!paperId) {
    const a = state.analysis;
    const analysisStatus = a ? pooledInputStatus(state) : 'none';
    if (a && analysisStatus === 'current') add('analysis', 'pooled', `${a.measure || 'effect'}; estimate ${a.estimate}; CI ${a.lo} to ${a.hi}; k ${a.k}; I² ${a.i2}; method ${a.method || ''}`);
    else if (a) add('analysis_status', 'pooled', `Pooled analysis ${analysisStatus}; inspect accepted inputs before using the result`);
    for (const b of state.manuscript?.blocks || []) add('manuscript_draft', String(b.id), b.text || (b.runs || []).map(r => r.t).join(''));
  }
}

/** The searchable entries; `quotes` from projectQuotes puts the cells' quotes in (without it the cells are listed by value). */
export function memoryEntries(state, { paperId = null, quotes = null } = {}) {
  const out = [];
  visitMemory(state, paperId, e => out.push(e), quotes);
  return out;
}

/** The project search; `quotes` from projectQuotes puts the cells' quotes in. searchProjectQuoted reads them first. */
export function searchProject(state, query, { paperId = null, limit = 12, quotes = null } = {}) {
  return rank(visit => visitMemory(state, paperId, visit, quotes), query, limit);
}
/** searchProject with the cells' quotes, read from the proofs of the study searched, or of every study one at a time (projectQuotes). */
export async function searchProjectQuoted(state, query, { paperId = null, limit = 12 } = {}) {
  return searchProject(state, query, { paperId, limit, quotes: await projectQuotes(state, { paperId }) });
}
/** searchProject over entries listed once (memoryEntries), for a caller that searches the same state many times. */
export const searchEntries = (entries, query, { limit = 12 } = {}) => rank(visit => entries.forEach(visit), query, limit);

function rank(each, query, limit) {
  const terms = words(query).slice(0, 16);
  if (!terms.length) return [];
  const variants = terms.map(forms);   // each word, its Turkish or English stem and the app's name for it, worth a little less (lib/search-smart.mjs)
  const cap = Math.max(1, Math.min(20, limit));
  const pass = near => {
    const best = [];
    let order = 0;
    each(e => {
      const hay = foldSearch(`${e.kind} ${e.id} ${e.text}`);
      let sum = 0, hits = 0, hayWords = null;
      for (const fs of variants) {
        let w = 0;
        for (const f of fs) if (hay.includes(f.t)) { w = Math.max(w, f.w); if (w === 1) break; }
        if (!w && near && slip(fs[0].t)) { hayWords ||= hay.split(/[^a-z0-9]+/); if (hayWords.some(h => near(fs[0].t, h, slip(fs[0].t)))) w = 0.5; }
        if (w) { sum += w; hits++; }
      }
      if (!hits) { order++; return; }
      const row = { e, order: order++, score: sum / terms.length + (hits === terms.length ? 1 : 0) };
      if (best.length === cap && row.score <= best.at(-1).score) return;
      const at = best.findIndex(x => row.score > x.score);
      best.splice(at < 0 ? best.length : at, 0, row);
      if (best.length > cap) best.pop();
    });
    return best.map(x => x.e);
  };
  const found = pass(null);
  return found.length ? found : pass(near);   // a typing slip is looked for only when nothing matched as typed
}

/** The synthesis settings as one list of rows, each with its `kind` (facet, arm, comparison, sheet, forest, overlap, outcome). */
export function synthesisRows(state) {
  const cfg = state.synthesis || {}, facets = Array.isArray(cfg.facets) ? cfg.facets : [], label = new Map((state.papers || []).map(p => [p.id, p.label || p.id]));
  const rows = facets.map(f => ({ kind: 'facet', id: f.id, label: f.label || f.id, levels: (f.levels || []).map(l => `${l.id}=${l.label || l.id}`).join('; '),
    rules: (f.rules || []).map(r => `${r.level} when ${(r.when || []).map(w => `${w.column.replace(/^.*\./, '')} ~ /${w.pattern}/`).join(' and ')}`).join('; ') + (f.otherwise ? `; otherwise ${f.otherwise}` : '') }));
  const stored = cfg.arms || {}, seen = new Set();
  for (const id of includedIds(state)) {
    const arms = [...new Set(cellRefsOf(state, { study: id }).filter(r => r.arm).map(r => r.arm))].sort();
    for (const arm of arms.length ? arms : ['']) {
      const key = `${id}@${arm}`; seen.add(key);
      const own = stored[key];
      const levels = Object.fromEntries(facets.map(f => [f.id, own?.facets?.[f.id] ?? ruleLevel(state, id, arm, f)]).filter(([, v]) => v != null));
      rows.push({ kind: 'arm', id: key, study: label.get(id) || id, arm: arm || '', stored: !!own, role: own?.role || (arm === 'arm2' ? 'C' : 'I'), fu: own?.fu ?? null,
        levels: Object.entries(levels).map(([k, v]) => `${k}=${v}`).join('; ') });
    }
  }
  for (const [key, own] of Object.entries(stored)) if (!seen.has(key)) rows.push({ kind: 'arm', id: key, study: label.get(key.slice(0, key.indexOf('@'))) || key, arm: key.slice(key.indexOf('@') + 1), stored: true, not_included: true,
    role: own?.role || '', fu: own?.fu ?? null, levels: Object.entries(own?.facets || {}).map(([k, v]) => `${k}=${v}`).join('; ') });
  for (const c of cfg.named?.comparisons || []) rows.push({ kind: 'comparison', id: c.code, title: c.title, studies: (c.studies || []).map(x => label.get(x) || x).join('; '), mix: c.mix || '' });
  for (const sh of cfg.sheets || []) rows.push({ kind: 'sheet', id: sh.id, title: sh.name, outcomes: (sh.outcomes || []).join(', '), sections: (sh.sections || []).map(x => x.title).join('; ') });
  for (const [id, fo] of Object.entries(cfg.forests || {})) rows.push({ kind: 'forest', id, by: fo.by || '', pool: !!fo.pool, sides: (fo.sides || []).join(' vs ') });
  for (const g of cfg.overlap || []) rows.push({ kind: 'overlap', id: g.id, studies: (g.studies || []).map(x => label.get(x) || x).join('; '), keep: g.keep ? label.get(g.keep) || g.keep : '' });
  // studies that may share patients and are in no overlap group yet (lib/overlap-proposals.mjs): a person decides (change op set_overlap)
  for (const x of overlapProposals(state)) rows.push({ kind: 'overlap-proposal', id: `${x.a}+${x.b}`, studies: x.labels.join('; '), strength: x.strength, shared_authors: x.shared.join(', '), last_author: x.last, centre: x.centre, institution: x.institution.join('; '), period: x.period, signals: x.signals.join(', ') });
  for (const o of state.outcomes || []) rows.push({ kind: 'outcome', id: o.id, name: o.name, measure: o.measure || '', derived: o.derived ? `${o.derived.kind} ${o.derived.rule || ''} of ${(o.derived.parts || []).join(', ')}` : '' });
  return rows;
}
