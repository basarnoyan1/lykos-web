// Exact project reads for a session without a configured model. These never call a model
// or perform a project action. Matching is deliberately limited to the advertised requests.
import { answerRecord, CHAT_VIEWS } from './chat-content.mjs';
import { nextResearchActions } from './research-workflow.mjs';
import { lib_tasks$nextOpenTasks as nextOpenTasks } from "../boot.mjs";
import { lib_screen$atFullText as atFullText, lib_screen$decisionAt as decisionAt, lib_screen$fullTextBegun as fullTextBegun } from "../boot.mjs";

function nextWork(s) {
  const saved = nextOpenTasks(s.todos);
  const linkedIds = new Set(saved.flatMap(t => t.link?.paperId ? [t.link.paperId] : []));
  const present = new Set();
  if (linkedIds.size) for (const paper of s.papers || []) {
    if (linkedIds.has(paper.id)) present.add(paper.id);
    if (present.size === linkedIds.size) break;
  }
  const items = saved.map(t => {
    const link = t.link, hasPage = CHAT_VIEWS.includes(link?.view);
    const hasPaper = !link?.paperId || present.has(link.paperId);
    return { text: t.text.slice(0, 240), savedTaskId: t.id, view: hasPage && hasPaper ? link.view : 'tasks',
      ...(hasPage && hasPaper && link.paperId ? { paperId: link.paperId } : {}) };
  });
  const noRecords = !s.papers?.length, noTasks = !s.todos?.length;
  let text = 'Start with your open tasks, ordered by priority and due date.';
  if (!items.length) {
    const next = nextResearchActions(s, { limit: 3 }).filter(a => CHAT_VIEWS.includes(a.view));
    items.push(...next.map(a => ({ text: a.text, view: a.view, ...(a.paperId ? {paperId:a.paperId} : {}) })));
    text = noRecords && noTasks ? 'There are no library records or saved tasks yet.' : 'These steps follow from the work recorded in this project.';
    if (!items.length) {
      if (noRecords && noTasks) items.push({ text: 'Find your first paper', view: 'search' });
      else if (s.todos?.some(t => t && !t.done && t.status !== 'done')) {
        text = 'The remaining saved tasks have open prerequisites. Review their dependencies in Tasks.';
        items.push({text:'Review task dependencies', view:'tasks'});
      } else {
        text = 'No actionable task or workflow step was found in the current project.';
        items.push({text:'Review project progress', view:'overview'});
      }
    }
  }
  return { text, blocks:[{key:'local-next', type:'actions', items}] };
}


function screeningAnswer(s, progress, match) {
  const stageNames = { ta: 'title and abstract', ft: 'full text' };
  const unit = match?.[1].toLowerCase() === 'studies' ? 'study' : 'record';
  const verdict = match?.[2].toLowerCase();
  const stage = match?.[3] && (/^full/i.test(match[3]) ? 'ft' : 'ta');
  const count = (n, noun) => n + ' ' + (n === 1 ? noun : noun === 'study' ? 'studies' : 'records');
  // Overall inclusion uses the review's current stage. Explicit stage requests count the
  // recorded decisions there, with linked reports counted once when the person asks for studies.
  const wanted = { included: 'include', excluded: 'exclude' }[verdict];
  const stages = stage ? [stage] : verdict === 'included' ? [fullTextBegun(s) ? 'ft' : 'ta'] : ['ta', 'ft'];
  const lines = stages.map(key => {
    const tallies = { include: 0, exclude: 0, uncertain: 0, unreviewed: 0 };
    const matching = new Set();
    for (const paper of s.papers || []) {
      if (key === 'ft' && !atFullText(s, paper)) continue;
      const vote = decisionAt(s, key, paper.id);
      const value = vote && !vote.needsCriteriaReview && Object.hasOwn(tallies, vote.decision) ? vote.decision : 'unreviewed';
      tallies[value]++;
      if (verdict === 'screened' ? value !== 'unreviewed' : value === wanted)
        matching.add(unit === 'study' ? paper.reportOf || paper.id : paper.id);
    }
    if (progress) return '| ' + [key === 'ta' ? 'Title and abstract' : 'Full text', ...Object.values(tallies)].join(' | ') + ' |';
    return `${count(matching.size, unit)} ${verdict} at ${stageNames[key]} screening`;
  });
  if (progress) return { text: ['Recorded screening decisions', '', '| Stage | Include | Exclude | Uncertain | Unreviewed |', '| --- | ---: | ---: | ---: | ---: |', ...lines].join('\n') };
  return { text: lines.join('. ') + '.' };
}

export function localAnswer(s, message, previous = null) {
  const q = String(message || '').trim().slice(0,1000).replace(/[?!.]+$/, '');
  if (/^what should i do next$/i.test(q)) return nextWork(s);
  const topic=q.replace(/^show\s+(?:me\s+)?(?:the\s+)?/i,'');
  const progress = /^screening (?:counts|status|progress)$/i.test(topic);
  const match = q.match(/^how many (studies|records|articles) (?:are|were|have been) (included|excluded|screened)(?: at (full[- ]text|title and abstract)(?: screening)?)?$/i);
  if (progress || match) return screeningAnswer(s, progress, match);
  let query='', page=1;
  if (/^(?:next|previous)(?: page)?$/i.test(q) && previous?.kind==='records') {
    query=previous.query; page=previous.page+(/^next/i.test(q)?1:-1);
  } else {
    const m=q.match(/^(?:find|search for) (?:a )?(?:stud(?:y|ies)|records?)\s+(.+)$/i);
    if (!m && !/^(?:show|list|browse) (?:the )?library records$/i.test(q)) return null;
    query=(m?.[1]||'').trim().replace(/^["“](.+)["”]$/,'$1');
  }
  const words=query.toLowerCase().split(/\s+/).filter(Boolean);
  const size=5, all=s.papers||[];
  // Keep only the requested page in the conversation, even for a 30,000-record project.
  const hits=words.length ? all.filter(p=>{const hay=[p.id,p.label,p.title,p.doi].join(' ').toLowerCase();return words.every(w=>hay.includes(w));}) : all;
  const pages=Math.max(1,Math.ceil(hits.length/size));page=Math.max(1,Math.min(page,pages));
  const records=hits.slice((page-1)*size,page*size).map(p=>answerRecord({id:p.id,key:p.key,label:p.label,title:p.title,authors:p.authors,year:p.year,doi:p.doi,journal:p.journal}));
  const text=hits.length ? hits.length+' library '+(hits.length===1?'record':'records')+(pages>1?', page '+page+' of '+pages+'. Use “next page” or “previous page”.':'.') : 'No library records matched “'+query+'”.';
  return {text, blocks:records.length?[{key:'local-library',type:'papers',title:'Library records',records}]:[],localQuery:{kind:'records',query,page}};
}
