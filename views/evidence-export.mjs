// Export evidence (docs/Evidence_Checks.md, "Export and counts", step 8): one HTML page of the checks still waiting for the owner (open,
// stale and waiting for evidence), each with its claim, the record card and the evidence cards as the dialog draws them. The clips are drawn
// here, once, into a hidden copy of the cards and kept as pictures (canvas to PNG data URLs) or as the sheet's small table; nothing is
// saved in the project. Like the Library's annotation export (views/library.mjs exportAnnotations): a page that stands alone.
import { store$get as get } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_dates$day as day, lib_dates$plural as plural } from "../boot.mjs";
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { evidencePage } from '../lib/evidence-page.mjs';
import { checksOf, statusOf, queueOf, VERDICT_NAME, latestAnswer, askerName } from '../lib/evidence-checks.mjs';
import { cardColumns } from '../lib/evidence-clips.mjs';
import { recordCard, pieceCard, clipDrawer } from './evidence-clips.mjs';

const COL = { supports: 'Supports', contradicts: 'Contradicts', context: 'Context' };
const STATE = { open: 'Open', stale: 'Answered before the value or its evidence changed', waiting: 'Waiting for evidence' };

/** The checks the page holds, in the queue's order: the queue (open and stale), then those waiting for evidence. */
export function exportList(s) {
  const q = queueOf(s), seen = new Set(q.map(c => c.id));
  const waiting = checksOf(s).filter(c => !seen.has(c.id) && statusOf(s, c) === 'waiting').map(c => ({ ...c, state: 'waiting' }));
  return [...q, ...waiting];
}

// the drawn cards as a page's: canvases become pictures, controls (Open, Go to) are dropped, placeholders say what was not drawn
function frozen(host) {
  for (const cv of host.querySelectorAll('canvas')) {
    const img = document.createElement('img');
    try { img.src = cv.toDataURL('image/png'); } catch { img.alt = 'Not drawn'; }
    img.alt ||= 'Clipping'; img.width = Math.min(cv.width, 720);
    cv.replaceWith(img);
  }
  for (const b of host.querySelectorAll('button, a[data-ec-goto]')) b.remove();
  for (const t of host.querySelectorAll('table')) t.setAttribute('border', '1');
  for (const td of host.querySelectorAll('td[data-ec-mark]')) { const m = document.createElement('mark'); m.append(...td.childNodes); td.append(m); }
  for (const el of host.querySelectorAll('[aria-busy]')) { el.removeAttribute('aria-busy'); if (!el.textContent.trim() && !el.querySelector('img, table')) el.textContent = 'Not drawn'; }
  return host.innerHTML;
}

/**
 * The page's HTML. `read(rel)` reads a project file (the open folder's by default). The cards are drawn in a hidden host on the page, one check
 * at a time; the PDFs are released at the end.
 */
export async function evidenceHtml({ read = null, s = get() } = {}) {
  const list = exportList(s), drawer = clipDrawer(read ? { readFile: read } : {});
  const host = document.createElement('div');
  host.hidden = true;   // the clips are canvases and tables: drawn without layout (a quote's page is drawn in its own off-screen holder)
  document.body.append(host);
  const parts = [];
  try {
    for (const c of list) {
      const cols = cardColumns(c);
      host.innerHTML = `${recordCard(s, c)}${['supports', 'contradicts', 'context'].map(r => (cols[r].length ? `<h3>${COL[r]}</h3>${cols[r].map(p => pieceCard(c, p)).join('')}` : '')).join('')}`;
      await drawer.draw(host, c);
      const a = latestAnswer(c);
      const meta = [['Asked', [c.by && c.by !== 'unknown' ? askerName(c.by) : '', day(c.at)].filter(Boolean).join(', ')], ['State', STATE[c.state] || c.state],
        ...(c.why ? [['Why', c.why]] : []), ...(a ? [['Last answer', `${VERDICT_NAME[a.verdict]} by ${Object.keys(c.answers).find(k => c.answers[k] === a) || 'a person'}, ${day(a.at)}`]] : [])];
      parts.push(`<section><h2>${esc(c.claim)}</h2><dl>${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${frozen(host)}</section>`);
    }
  } finally { host.remove(); await drawer.release(); }
  const title = `${s.project?.name || 'Project'}: evidence to check`;
  // a page that stands alone (saved and opened outside the app): plain HTML that reads without a stylesheet (the app's layout rules are the
  // app's); the marked cells are <mark>, the sheets' tables keep their rules, the clips are pictures at the width they were drawn
  return evidencePage({ title, line: list.length ? `${plural(list.length, 'claim', 'claims')} to check, ${day(new Date().toISOString())}` : 'No claims to check', sections: parts });
}

/** Saves the page (Export evidence). Answers what saveFile answers. */
export async function exportEvidence({ read = null } = {}) {
  const html = await evidenceHtml({ read });
  return saveFile(html, `${String(get().project?.name || 'project').replace(/[^\w-]+/g, '-')}-evidence-checks.html`, 'text/html');
}
