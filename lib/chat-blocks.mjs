import { lib_paging$wirePager as wirePager } from "../boot.mjs";
import { exclusionPreview } from './scientific-exclusions.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { artifactHtml } from './research-artifacts.mjs';
import { lib_html$esc as esc, lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { keptBy } from './record-index.mjs';
import { lib_search_library$libraryIndex as libraryIndex } from "../boot.mjs";
import { lib_chat_conversation$foldedSources as foldedSources } from "../boot.mjs";
import { safeAnswerUrl, CHAT_VIEWS } from './chat-content.mjs';
import { lib_chat_math$renderChatInline as renderChatInline } from "../boot.mjs";
import { fitFigure } from './split-fit.mjs';
import { renderOutput, previewHtml, chartSvg } from './output-render.mjs';
import { survivalInputStatus, chatSurvivalPlot } from './survival-run.mjs';
import { lib_ui_components$uiLink as uiLink, lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiNotice as uiNotice } from "../boot.mjs";
import { doiQuery, doiRecords } from './doi.mjs';
import { suggestionState } from './task-suggest.mjs';
import { studyColumn } from './chat-study.mjs';
import { queryWords } from './assistant-work.mjs';
import { columnChart, barChart } from './charts.mjs';
import { writeOpen, writeParts } from './tracked-edit.mjs';

// A table that counts something (a label and one number per row, three rows or more) is drawn, as a person would draw it (owner,
// 2026-10-22, on "the distribution of papers by year": "visualization could also be much better"): years as columns over a continuous
// axis, every year between the first and the last shown, the count on each column; anything else as bars by count. The table stays under it.
const countNum = v => { const n = Number(String(v ?? '').replace(/,/g, '').trim()); return String(v ?? '').trim() !== '' && Number.isFinite(n) ? n : null; };
export function countChart(b, state) {
  const cols = b.columns || [], rows = b.rows || [];
  const counts = /^(count|frequency|studies|records|articles|papers|patients|participants|n)$/i.test(String(cols[1] || '').trim());
  if (!counts || cols.length !== 2 || rows.length < 3 || rows.some(r => { const n = countNum(r[1]); return !Number.isSafeInteger(n) || n < 0; })) return '';
  const title = shownTitle(b,state) || `${cols[1]} by ${cols[0]}`;
  // the records behind each row, kept with a query's result (chat-tools.mjs), so a press on a column opens them (lib/chart-interact.mjs)
  const refs = b.provenance?.refs || [], ids = k => refs[k]?.length ? { ids: refs[k] } : {};
  if (rows.every(r => /^\d{4}$/.test(String(r[0]).trim()))) {
    const by = new Map(rows.map((r, k) => [Number(r[0]), { count: countNum(r[1]), ...ids(k) }])), ys = [...by.keys()], lo = Math.min(...ys), hi = Math.max(...ys);
    if (hi - lo > 150) return '';
    const bars = Array.from({ length: hi - lo + 1 }, (_, i) => ({ label: String(lo + i), count: 0, ...by.get(lo + i) }));
    return `<figure class="chat-chart">${columnChart(bars, { width: 640, height: 200, yLabel: '', flush: true, title })}</figure>`;
  }
  const bars = rows.map((r, k) => ({ label: String(r[0]), count: countNum(r[1]), ...ids(k) })).sort((a, z) => z.count - a.count);
  return `<figure class="chat-chart">${barChart(bars, { width: 640, xLabel: '', flush: true, title })}</figure>`;
}
const btn=(action,key,text,disabled=false)=>`<button type="button" data-chat-action="${action}" data-chat-key="${key}"${disabled?' disabled':''}>${esc(text)}</button>`;
// A block's acts are builder bars: the id carries where the block is drawn (log, details, live) so one block shown twice never repeats an id.
// an answer block's commands are quiet (a fill when pointed at): the answer is the content, its tools stay out of the way (owner, 2026-10-22)
const act=(mode,action,key,label,extra={})=>({id:`chat-${mode}-${action}-${key}`,label,role:'quiet',attrs:{'data-chat-action':action,'data-chat-key':key},...extra});
const actBar=(mode,name,key,label,actions,cls)=>actions.length?uiBar({kind:'foot',label,id:`chat-${mode}-${name}-${key}`,...(cls?{cls}:{}),actions}):'';
const GENERIC_TITLE=/^(query result|results?)$/i;
const shownTitle=(b,state)=>b.type==='table'&&GENERIC_TITLE.test(String(b.title||'').trim())&&b.provenance?.query?.from?queryWords(b.provenance.query,state)||b.title:b.title;
const viewLabel=view=>view==='search'?'Literature':view.charAt(0).toUpperCase()+view.slice(1);
const taskExists=(s,text)=>(s.todos||[]).some(t=>t.text===text);
export const paperTask=p=>`Read: ${p.title}`.slice(0,240);
export const paperUrl=p=>safeAnswerUrl(p.url)|| (p.pmid?`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(p.pmid)}/`:p.doi?`https://doi.org/${encodeURIComponent(p.doi)}`:'');
// The records of a papers block as a list: the title opens the preview, the authors and a source link are the detail line, and (in the details view)
// Add to Library and Create task are the two control columns.
function paperList(records,b,key,state,index,{detailed,mode}) {
 const shown=records.slice(0,detailed?20:3);
 if(!shown.length)return '';
 return uiList({label:'Records',cls:'chat-paper-list',cols:detailed?['add','task']:[],rows:shown.map(p=>{
  const id=`${key}:${b.records.indexOf(p)}`,known=index.find(p),url=paperUrl(p),task=taskExists(state,paperTask(p));
  const meta=[p.authors?.slice(0,2).join(', '),p.year,p.journal].filter(Boolean).join('; ');
  return uiRow({cls:'chat-paper',main:{html:`<button class="chat-paper-title" data-chat-action="preview" data-chat-key="${id}">${esc(p.title||'Untitled record')}</button>`,wrap:true,
    detail:[esc(meta),url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Source ↗</a>`:'']},
   cells:detailed?[{col:'add',kind:'control',html:btn('add',id,known?'In Library':'Add to Library',!!known)},{col:'task',kind:'control',html:btn('paper-task',id,task?'Task added':'Create task',task)}]:[]});
 })});
}
// Paging belongs to a frozen result, including when the same historical card is drawn again.
const exclusionViews = new WeakMap();
function survivalExclusions(excluded, turn, block) {
 const id = `chat-exclusions-${turn}-${block}`, view = exclusionViews.get(excluded) || { page: 1, open: false };
 exclusionViews.set(excluded, view);
 return disclosure({ title: 'Excluded patients', count: excluded.length, open: view.open,
  attrs: { 'data-chat-exclusions': `${turn}:${block}` },
  body: exclusionPreview(excluded, { id, page: view.page, showId: true }) });
}
export function renderAnswerBlocks(blocks,turn,state,{detailed=false,offset=0,live=false,hasReply=false,chartModels=null}={}) {
 let index;
 const mode=live?'live':detailed?'detail':'log';
 const supporting = [], folded = !detailed && !live ? foldedSources(blocks || [], hasReply) : new Set();
 const answer = (blocks||[]).slice(0,12).map((b,j)=>{
  const key=`${turn}:${j+offset}`;let body='';
  if (b.type === 'checks' && b.issues?.length) return disclosure({title:'Research checks',count:b.issues.length,
    attrs:{'data-activity-key':`checks-${key}`},body:`<ul>${b.issues.map(x=>`<li><strong>${esc(x.check)}</strong> ${esc(x.detail)}</li>`).join('')}</ul>`});
  if(b.type==='budget'&&b.budget){const p=b.budget,phases=Array.isArray(p.phases)?p.phases:[],quantity=n=>Number.isFinite(Number(n))?Number(n).toLocaleString():'Unavailable';body=`<p class="chat-block-note">${esc(quantity(p.ceiling?.calls))} model calls, ${esc(quantity(p.ceiling?.tokens))} measured tokens</p>${phases.length?`<table aria-label="Research phase allocations"><thead><tr><th scope="col">Phase</th><th scope="col">Calls</th><th scope="col">Tokens</th></tr></thead><tbody>${phases.map(x=>`<tr><th scope="row">${esc(x?.title)}</th><td>${esc(quantity(x?.calls))}</td><td>${esc(quantity(x?.tokens))}</td></tr>`).join('')}</tbody></table>`:''}<p class="chat-block-note">${esc(p.outputLimit?.note||'Budget estimates require provider usage checks.')}</p>`;}
  if(b.type==='claims'&&b.report){const claims=(Array.isArray(b.report.claims)?b.report.claims:[]).filter(Boolean).map(c=>({...c,issues:Array.isArray(c.issues)?c.issues:['Claim checks unavailable.']}));body=`<p class="chat-block-note">${claims.filter(c=>!c.issues.length).length} with located evidence, ${claims.filter(c=>c.issues.length).length} unresolved</p><table aria-label="Evidence claim checks"><thead><tr><th scope="col">Claim</th><th scope="col">Check</th><th scope="col">Evidence</th></tr></thead><tbody>${(detailed?claims:claims.slice(0,4)).map(c=>`<tr><th scope="row">${esc(c.text)}</th><td>${esc(c.issues.length?c.issues.join(' '):'Evidence located; human review required')}</td><td>${esc((Array.isArray(c.locators)?c.locators:[]).filter(Boolean).map(e=>`${e.doc_id}${e.page?`, p. ${e.page}`:''}${e.located?'':', unverified'}`).concat((Array.isArray(c.result_tokens)?c.result_tokens:[]).filter(Boolean).map(t=>`{{${t.key}}}`)).join('; '))}</td></tr>`).join('')}</tbody></table><p class="chat-block-note">${esc(b.report.note)}</p>`;}
  if(b.type==='papers'){
   index??=keptBy(state,'libraryIndex',['papers'],st=>libraryIndex(st.papers||[]));
   const doi=doiQuery(b.query),records=doiRecords(b.query,b.records),total=doi?records.length:b.total;
   body=`${b.query?`<p class="chat-block-note">${esc(b.query)}</p>`:''}${doi&&!records.length?`<p class="chat-block-note">No exact DOI match in ${esc(b.title||'this source')}.</p>`:''}${paperList(records,b,key,state,index,{detailed,mode})}${total!=null?`<p class="chat-block-note">${Math.min(records.length,detailed?20:3)} shown, ${esc(total)} matching ${total===1?'record':'records'}</p>`:''}`;
  }
  if(b.type==='progress'){
   const c=b.counts||{},total=Number(b.total)||0,attached=Number(c.attached_pdf)||0,decided=(Number(c.include)||0)+(Number(c.exclude)||0);
   body=`<div class="chat-progress"><div><span>PDFs attached</span><strong>${attached} / ${total}</strong></div><progress aria-label="PDFs attached" value="${attached}" max="${Math.max(1,total)}"></progress><div><span>Screening decided</span><strong>${decided} / ${total}</strong></div><progress aria-label="Screening decided" value="${decided}" max="${Math.max(1,total)}"></progress><p class="chat-block-note">${esc(c.missing_pdf||0)} missing attachments, ${esc(c.undecided||0)} undecided, ${esc(c.uncertain||0)} uncertain</p></div>${actBar(mode,'progress',key,'Progress actions',[act(mode,'view',`${key}:library`,'Open Library'),act(mode,'view',`${key}:screening`,'Open Screening')])}<p class="chat-block-note">Counts at response time</p>`;
  }
  // Suggested tasks: Add is the acceptance (lib/task-suggest.mjs addSuggested, the add_task op's own write); its label never changes, so
  // nothing moves: a suggestion an open task already says is drawn disabled with the reason as its tooltip.
  // a page the assistant arranged while the person was on another (lib/chat-tools.mjs arrange_page): what it set, and Open, which goes there
  if(b.type==='arranged')body=uiNotice({id:`chat-${mode}-arranged-${key}`,label:b.title||'Arranged',text:b.text||b.title||'Arranged',
    actions:CHAT_VIEWS.includes(b.view)?[{id:`chat-${mode}-arranged-open-${key}`,label:'Open',role:'secondary',attrs:{'data-chat-action':'view','data-chat-key':`${key}:${b.view}`}}]:[]});
  if(b.type==='actions' && b.items?.length)body=uiList({label:'Suggested tasks',cls:'chat-action-list',cols:['task'],rows:(b.items||[]).slice(0,detailed?8:3).map((a,k)=>{
   const saved=a.savedTaskId && state?.todos?.some(t=>t.id===a.savedTaskId);
   const have=saved?'Already in Tasks':suggestionState(a.text,state),nav=a.view&&CHAT_VIEWS.includes(a.view);
   return uiRow({main:{html:nav?`<button class="chat-action-name" data-chat-action="navigate" data-chat-key="${key}:${k}">${esc(a.text)}</button>`:esc(a.text)},
    cells:[{col:'task',...(detailed||nav?{kind:'control',html:`<button type="button" class="quiet" data-chat-action="task" data-chat-key="${key}:${k}" aria-label="${esc(have?`${have}: ${a.text}`:`Add to tasks: ${a.text}`)}" title="${esc(have||'Add to tasks')}"${have?' disabled':''}>Add</button>`}:{kind:'visual',html:''})}]});})});
  // A table with no rows is one line, not a bare header with its Copy and Download; a stored query result is named for what it asked, so a stack of them is told apart.
  const emptyTable=b.type==='table'&&!(b.rows||[]).length;
  const study=b.type==='table'&&!emptyTable?studyColumn(state,b.columns,b.rows||[]):null;
  if(emptyTable)body='<p class="chat-block-note">No rows matched.</p>';
  else if(b.type==='table'){const chart=b.display==='table'?'':countChart(b,state),table=`<div class="chat-table-wrap" tabindex="0" aria-label="${esc(shownTitle(b,state))}"><table style="--cols:${(b.columns||[]).length||1}"><thead><tr>${(b.columns||[]).map(x=>`<th>${renderChatInline(x)}</th>`).join('')}</tr></thead><tbody>${(b.rows||[]).slice(0,detailed?100:4).map((r,k)=>`<tr>${r.map((x,c)=>`<td>${study?.col===c&&study.ids[k]!=null?`<button type="button" class="chat-paper-title" data-chat-action="study" data-chat-key="${key}:${k}" data-paper-id="${esc(study.ids[k])}" title="Open study">${renderChatInline(x)}</button>`:renderChatInline(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;body=chart?chart+disclosure({title:'Table',count:(b.rows||[]).length,body:table,className:'chat-table-under'}):table;}
  if(b.type==='metrics')body=`<dl class="chat-metrics">${(b.items||[]).map(x=>`<div><dt>${esc(x.label)}</dt><dd>${esc(x.value)} ${esc(x.unit||'')}</dd></div>`).join('')}</dl>`;
  if(b.type==='bars'){
   const max=Math.max(1,...(b.items||[]).map(x=>Number(x.value)||0));
   body=`<div class="chat-bars">${(b.items||[]).map(x=>`<div><span>${esc(x.label)}</span><strong>${esc(x.value)} ${esc(x.unit||'')}</strong><progress aria-label="${esc(x.label)}" max="${max}" value="${Math.max(0,Number(x.value)||0)}"></progress></div>`).join('')}</div>`;
  }
  // A preview or proposed output uses the current project. Keep its evaluated data for redrawing at the pane width.
  if(b.type==='output'&&b.spec){
   let inner;
   try {
     const model=renderOutput(state,b.spec);
     if (model.spec.kind==='chart') chartModels?.set(key,model);
     inner=previewHtml(model,{rows:6,groups:1,width:380});
   } catch(error) { inner=`<p class="chat-block-note">${esc(error.message)}</p>`; }
   body=`<div class="chat-output"${b.spec.kind==='chart'?` data-chat-chart="${key}"`:''}>${inner}</div>${b.preview?'':btn('view',`${key}:outputs`,'Open tables and figures')}`;
  }
  if(b.type==='workflow'){
   const r=b.data||{};
   body=`${r.status?`<p>${esc(r.status)}${r.error?`: ${esc(r.error)}`:''}</p>`:''}${r.items?`<ul class="chat-workflow-list">${r.items.map(x=>`<li><strong>${esc(x.label||x.name||x.id)}</strong><span>${esc(x.state||x.status||'')}</span></li>`).join('')}</ul>`:''}${r.logs?.length?`<details class="chat-fold"><summary>Block log (${r.logs.length})</summary>${r.logs.map(l=>`<p class="chat-block-note">${esc(l.event)}: ${esc(l.message)}</p>`).join('')}</details>`:''}${r.text?`<details class="chat-fold"><summary>Output</summary><p>${esc(r.text)}</p></details>`:''}${btn('view',`${key}:workflows`,'Open workflows')}`;
  }
  if(b.type==='artifact'&&b.artifact)body=detailed?artifactHtml(b.artifact):`<p class="chat-block-note">Draft ${esc(b.artifact.kind)}, ${b.artifact.sections.length} sections${b.artifact.sources.length?`, ${b.artifact.sources.length} sources`:''}</p>`;
  if(b.type==='survival'&&b.analysis?.ext?.km){
   const status=survivalInputStatus(state,b.analysis),ext=b.analysis.ext,excluded=ext.population?.excluded||[];
   body=`${status==='stale'?'<p class="chat-block-note" role="status">Patient data changed. This figure shows the frozen cohort at response time; draw it again before using current results.</p>':status==='untracked'?'<p class="chat-block-note">This figure has no verified input snapshot.</p>':''}<div class="chat-table-wrap" role="region" tabindex="0" aria-label="Kaplan–Meier curve and number at risk"><div class="chat-survival-figure chart-svg">${sanitizeSvg(chatSurvivalPlot(b.analysis,'screen'))}</div></div>${ext.km.warnings.map(w=>`<p class="chat-block-note">${esc(w)}</p>`).join('')}${detailed&&excluded.length?survivalExclusions(excluded,turn,j+offset):''}`;
  }
  if(b.type==='plan'&&b.plan){
   const steps=b.plan.steps,done=steps.filter(s=>s.status==='done').length;
   const pending=steps.filter(s=>s.status!=='done');
   const shown=detailed||live?steps:pending.length?pending.slice(0,3):steps.slice(-3);
   body=`<p class="chat-block-note">${esc(b.plan.objective)}</p><ol class="research-plan">${shown.map(s=>`<li data-state="${s.status}"><span class="plan-status" title="${esc(s.status)}">${icon(s.status==='done'?'check':s.status==='blocked'?'close':s.status==='active'?'run':'minus')}</span><div>${!live&&CHAT_VIEWS.includes(s.view)?uiLink({ label: s.title, attrs: { 'data-chat-action': 'plan-step', 'data-chat-key': `${key}:${steps.indexOf(s)}` } }):`<span>${esc(s.title)}</span>`}${(detailed||live&&['active','blocked'].includes(s.status))&&s.detail?`<p class="meta">${esc(s.detail)}</p>`:''}</div><span class="meta">${esc(s.status)}</span></li>`).join('')}</ol><p class="chat-block-note">${done} of ${steps.length} steps completed</p>${detailed&&b.plan.deliverables.length?`<p>${esc(b.plan.deliverables.join('; '))}</p>`:''}`;
  }
  // A tracked change the assistant wrote in a page (lib/tracked-edit.mjs): what it took out and put in, read from the page as it is now,
  // and while it stands undecided, Show, Accept and Reject for that change alone.
  if(b.type==='written'){
   const all=state?.manuscript?.blocks||[],at=all.find(x=>x.id===b.block),open=writeOpen(all,b.write);
   // the words around a change are kept short: the end of what comes before, the start of what follows, both ends between two changes
   const parts=at&&open?writeParts(at,b.write):[],n=parts.length,near=(t,k)=>t.length<=140?t:k===0?`…${t.slice(-80)}`:k===n-1?`${t.slice(0,80)}…`:`${t.slice(0,60)}…${t.slice(-60)}`;
   body=open?`<p class="chat-written">${parts.map((x,k)=>x.del?`<del>${esc(x.del)}</del>`:x.ins?`<ins>${esc(x.ins)}</ins>`:esc(near(x.same,k))).join('')}</p>`
     :`<p class="chat-block-note">${esc(b.decided==='accept'?'Accepted':b.decided==='reject'?'Rejected':'Decided in the manuscript')}</p>`;
  }
  // A question back to the person (ask_person; Unify, Gumloop): the choices as rows, each one button with its number key; while the turn waits
  // (live) a press answers it, afterwards the pick stays pressed. Other puts the answer in the person's own words, from the composer.
  if(b.type==='choose'&&Array.isArray(b.choices)){
   const waiting=live&&!b.picked,picked=b.picked?.label;
   // every choice the same row: the number in one small mark, the title (Recommended a quiet word after it), the second line under it
   const choice=(attr,mark,label,{detail='',rec=false,on=false}={})=>`<button type="button" class="chat-choice" ${attr} aria-pressed="${String(on)}"${waiting?'':' disabled'}><span class="chat-choice-key" aria-hidden="true">${mark}</span><span class="chat-choice-text"><span class="chat-choice-label">${esc(label)}${rec?' <span class="chat-choice-rec">Recommended</span>':''}</span>${detail?`<span class="chat-choice-detail">${esc(detail)}</span>`:''}</span></button>`;
   const rows=b.choices.map((c,k)=>choice(`data-choose-pick="${k}"`,String(k+1),c.label,{detail:c.detail,rec:c.recommended,on:picked===c.label}));
   if(waiting||b.picked?.other)rows.push(choice('data-choose-other',icon('draft-question',{size:12}),b.picked?.other?b.picked.label:'Other',{on:!!b.picked?.other}));
   body=`<div class="chat-choices" role="group" aria-label="${esc(b.question||'Question')}" data-choose="${key}"${waiting?' data-waiting':''}>${rows.join('')}</div>`;
  }
  // Setting changes the person asked for (change_settings; lib/setting-registry.mjs): each change from what to what, then one notice that asks
  // Apply or Cancel; once applied it says so and offers Undo; nothing on the card changes a setting before Apply.
  if(b.type==='settings'&&Array.isArray(b.changes)){
   const state=b.state||'proposed',n=b.changes.length,what=n===1?'1 change':`${n} changes`;
   const rows=[...b.changes.map(c=>uiRow({attrs:{'data-setting':c.key},main:{html:esc(c.label),detail:[`${esc(c.fromText)} → ${esc(c.toText)}`,esc(c.scope==='this project'?'This project':c.scope==='this computer'?'This computer':'Every project')],wrap:true}})),
    ...(b.refused||[]).map(r=>uiRow({main:{html:esc(r.label||r.key),detail:[esc(`Not changed: ${r.reason}`)],wrap:true}}))];
   const kept=(b.kept||[]).length?`, except ${b.kept.join(', ')}: changed since`:'';
   const text=state==='applied'?`Applied ${what}`:state==='cancelled'?'Cancelled. Nothing changed':state==='undone'?`Undone${kept}`:`Apply ${what}?`;
   const press=(action,label,extra={})=>({id:`chat-${mode}-${action}-${key}`,label,attrs:{'data-chat-action':action,'data-chat-key':key},...extra});
   const acts=live?[]:state==='proposed'?[press('settings-apply','Apply',{role:'primary',icon:'check'}),press('settings-cancel','Cancel',{role:'quiet'})]:state==='applied'?[press('settings-undo','Undo',{icon:'undo'})]:[];
   body=`${uiList({label:'Setting changes',cls:'chat-settings',rows})}${uiNotice({id:`chat-${mode}-settings-${key}`,label:'Setting changes',text,actions:acts})}`;
  }
  // a tracked write is one of the changes listed under the answer's review line (lib/review-walk.mjs); the details view keeps the words it changed
  if(b.type==='written'&&!detailed)return '';
  if(b.type==='progress'&&!detailed){const c=b.counts||{};body=`<p class="chat-block-note">${esc(c.attached_pdf||0)} PDFs attached, ${esc(c.undecided||0)} undecided, ${esc(c.uncertain||0)} uncertain</p><p class="chat-block-note">Counts at response time</p>`;}
  const downloadable=['artifact','table','metrics','bars','output','survival'].includes(b.type);
  if(['claims','budget'].includes(b.type)&&body)body=`<div class="chat-table-wrap" role="region" tabindex="0" aria-label="${esc(b.title||'Research results')}">${body}</div>`;
  const truncated=(b.type==='table'&&(b.rows||[]).length>4)||(b.type==='actions'&&(b.items||[]).length>3);
  const needsDetails=truncated||!['table','actions','metrics','bars','written','choose','settings'].includes(b.type);
  const controls=body&&!live&&!emptyTable ? actBar(mode,'controls',key,'Block actions',[
   ...(b.type==='table'?[act(mode,'copy-table',key,'Copy table')]:[]),
   ...(!detailed&&needsDetails?[act(mode,'details',key,b.type==='actions'?`All ${b.items.length} steps`:'Details')]:[]),
   ...(downloadable?[act(mode,'download',key,'Download',{icon:'download',menu:true})]:[]),
   ...(b.type==='artifact'&&detailed?[act(mode,'manuscript',key,'Insert in manuscript')]:[]),
   ...(b.type==='plan'&&b.plan?.steps?.some(s=>s.status!=='done')?[act(mode,'continue',key,'Continue research')]:[]),
   ...(b.type==='written'&&writeOpen(state?.manuscript?.blocks,b.write)?[act(mode,'written-show',key,'Show in manuscript'),act(mode,'written-accept',key,'Accept',{icon:'check'}),act(mode,'written-reject',key,'Reject',{icon:'close'})]:[])],'chat-block-controls') : '';
  const title=b.type==='settings'?'Setting changes':b.type==='actions'?'Suggested tasks':b.type==='written'?`${b.label||'Edited paragraph'} in the manuscript`:shownTitle(b,state)||'Answer details';   // one word for model-suggested work, whatever the model titled it
  const section = body?`<section class="chat-block" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${body}${b.note&&!emptyTable?`<p class="chat-block-note">${esc(b.note)}</p>`:''}${controls}</section>`:'';
  if (folded.has(b) && section) { supporting.push(section); return ''; }
  return section;
 }).join('');
 return answer + (supporting.length ? disclosure({title:'Supporting data',count:supporting.length,
   attrs:{'data-activity-key':`sources-${turn}`},body:supporting.join('')}) : '');
}
export function wireAnswerBlocks(host,turns,actions,chartModels) {
 if (chartModels?.size) for (const box of host.querySelectorAll('[data-chat-chart]')) {
   const model = chartModels.get(box.dataset.chatChart);
   if (model) fitFigure(box.querySelector('.out-preview-chart'), width => chartSvg(model, {width,page:12}));
 }
 host.querySelectorAll('[data-chat-exclusions]').forEach(details => {
  const [turn, block] = details.dataset.chatExclusions.split(':').map(Number);
  const excluded = turns[turn]?.blocks?.[block]?.analysis?.ext?.population?.excluded;
  const view = exclusionViews.get(excluded);
  if (!view) return;
  const id = `chat-exclusions-${turn}-${block}`;
  details.ontoggle = () => { view.open = details.open; };
  function wire() {
   wirePager(details, id+'-pages', page => {
    view.page = page; view.open = details.open;
    details.querySelector('#'+id).outerHTML = exclusionPreview(excluded, { id, page, showId: true });
    wire();
   });
  }
  wire();
 });
 host.querySelectorAll('[data-chat-action]').forEach(button=>button.onclick=async()=>{
  const [i,j,k]=button.dataset.chatKey.split(':'),b=turns[+i]?.blocks?.[+j];if(!b)return;
  const action=button.dataset.chatAction,record=b.records?.[+k],p=record&&doiRecords(b.query,[record]).length?record:null,item=b.items?.[+k];
  try{
   if(action==='study'&&button.dataset.paperId)actions.study?.(button.dataset.paperId);
   if(action==='details')actions.details?.(+i,+j);
   if(action==='download')actions.download?.(b,button);
   if(action==='manuscript')actions.manuscript?.(b.artifact,button);
   if(action==='continue')await actions.continue?.(b.plan);
   if(action==='plan-step'){const step=b.plan?.steps?.[+k];if(step&&CHAT_VIEWS.includes(step.view))await actions.go(step.view,step.paperId);}
   if(action==='preview'&&p)await actions.preview(p);
   if(action==='add'&&p)await actions.add(p);
   if(action==='paper-task'&&p)actions.task(paperTask(p));
   if(action==='task'&&item){const r=await actions.suggest?.(item);if(r?.refused)throw new Error(r.refused);}
   if(action==='navigate'&&item&&CHAT_VIEWS.includes(item.view))await actions.go(item.view,item.paperId);
   if(action==='view'&&CHAT_VIEWS.includes(k))await actions.go(k);
   if(action==='written-show')await actions.showWrite?.(b);
   if(action==='written-accept'||action==='written-reject'){await actions.decideWrite?.(b,action==='written-accept'?'accept':'reject');b.decided=action==='written-accept'?'accept':'reject';actions.refresh?.();}
   // a press on a settings card (lib/setting-registry.mjs decideCard): the writes, then the card's state saved with the chat it is in
   if(action.startsWith('settings-')){button.disabled=true;const [reg,chat]=await Promise.all([import('./setting-registry.mjs'),import('./assistant.mjs')]);
    await reg.decideCard(action.slice(9),{threadId:chat.currentSession()?.id,message:+i,block:+j});actions.refresh?.();return;}
   if(action==='copy-table'){await navigator.clipboard.writeText([b.columns,...b.rows].map(r=>r.join('\t')).join('\n'));button.textContent='Copied';return;}
   if(['add','task','paper-task'].includes(action))actions.refresh();
  }catch(error){button.textContent='Try again';const note=button.closest('.chat-block')?.querySelector('.chat-block-error')||Object.assign(document.createElement('p'),{className:'chat-block-note chat-block-error',role:'alert'});note.textContent=String(error.message||error);button.closest('.chat-block')?.append(note);}
 });
}
