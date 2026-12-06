// The drawing and the downloads of what a chat answer carries besides text: tables, charts, survival plots, deliverables and output files (about 25
// modules with the Word, Excel and figure writers). The shell draws the transcript at once and imports this file when an answer holds blocks or a
// button needs it (app.mjs `chatAnswers`, lib/lazy.mjs); nothing else imports it.
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { renderAnswerBlocks, wireAnswerBlocks } from './chat-blocks.mjs';
import { lib_chat_conversation$foldedSources as foldedSources } from "../boot.mjs";
import { lib_chat_math$omitRepeatedTables as omitRepeatedTables } from "../boot.mjs";
import { renderOutput } from './output-render.mjs';
import { artifactText, artifactPages } from './research-artifacts.mjs';

export { renderAnswerBlocks, wireAnswerBlocks, artifactPages };
export { artifactBlocks, artifactText, downloadArtifact, validateArtifact } from './research-artifacts.mjs';
export { outputFiles } from './output-render.mjs';
export { downloadSurvivalBlock } from './chat-survival.mjs';

// Output previews draw the first six rows of the first group in chat. Compare exactly what is shown,
// with the chosen column labels and formatting. A past output can fail to resolve against today's project.
function previewTable(b,state) {
  if (b.spec?.kind !== 'table') return null;
  try {
    const m=renderOutput(state,b.spec);
    return {columns:m.columns.map(c=>c.label),rows:m.groups[0]?.cells.slice(0,6)||[]};
  } catch { return null; }
}

function projectedAnswer(turn,state,copy) {
  const text=String(turn.text||''),blocks=turn.blocks||[];
  if (!copy && (!blocks.length || !text.includes('|'))) return text;
  const folded=foldedSources(blocks,text.trim()),tables=[],parts=[];
  for(const b of blocks){
    if(folded.has(b))continue;
    const table=b.type==='table'?b:b.type==='output'?previewTable(b,state):null;
    if(table)tables.push(table);
    if(!copy)continue;
    if(b.type==='output')parts.push(b.spec?.title);
    if(table)parts.push([table.columns,...table.rows].map(row=>row.join('\t')).join('\n'));
    else if(b.artifact)parts.push(artifactText(b.artifact));
    else if(b.items)parts.push(b.items.map(i=>i.text||`${i.label}: ${i.value}`).join('\n'));
  }
  const prose=omitRepeatedTables(text,tables);
  return copy?[prose,...parts].filter(Boolean).join('\n\n'):prose;
}

export const displayedAnswerText=(turn,state)=>projectedAnswer(turn,state,false);
export const copiedAnswerText=(turn,state)=>projectedAnswer(turn,state,true);

/** The study or answer block opened from the conversation in Details. */
export function previewSection(peek, block, turns, state, actions) {
  const back = uiBar({ kind: 'head', density: 'dense', label: 'Preview navigation', id: 'chat-detail-nav',
    lead: { back: { id: 'chat-detail-back', label: 'Chat' } }, actions: [{ id: 'chat-detail-page', label: 'Page details', role: 'quiet' }] });
  if (peek.record) {
    const p = peek.record, citation = [p.authors?.join(', '), p.journal, p.year].filter(Boolean).join('; ');
    return { title: 'Study preview', html: back + `<div class="research-artifact"><h4>${esc(p.title)}</h4><p class="meta">${esc(citation)}</p>
      <p>${esc(p.abstract || 'No abstract was returned by this source.')}</p><button data-chat-add-record>Add to Library</button></div>`,
      wire: host => { host.querySelector('[data-chat-add-record]').onclick = () => actions.add(p); } };
  }
  let preview = '';
  if (block.type === 'artifact' && block.artifact.kind === 'infographic') {
    const pages = artifactPages(block.artifact);
    preview = disclosure({ title: 'Figure preview', meta: `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`,
      body: `<div class="chat-figure-pages" tabindex="0" role="region" aria-label="Figure pages">${pages.map((p, i) => `<figure aria-label="Page ${i + 1} of ${pages.length}">${p}</figure>`).join('')}</div>` });
  }
  const chartModels = new Map();
  const html = back + preview + renderAnswerBlocks([block], peek.turn, state, { detailed: true, offset: peek.block, chartModels });
  return { html, wire: host => wireAnswerBlocks(host, turns, actions, chartModels) };
}
