// Manuscript: find and replace in the document's blocks, drawn as the highlights of the page (views/manuscript.mjs wires it).
import { findMatches, replaceMatches } from '../lib/manuscript-doc.mjs';
import { blocksOf, MS, H } from './manuscript-core.mjs';

const commitDoc = (...a) => H.commitDoc(...a);
const blockPoint = (...a) => H.blockPoint(...a);
const pointAt = (...a) => H.pointAt(...a);

// ---- find and replace -------------------------------------------------------------------

function findRange(page, m) {
  if (m.cell) {
    const box = page.querySelector(`.mb-cell[data-b="${CSS.escape(m.id)}"][data-r="${m.cell[0]}"][data-c="${m.cell[1]}"]`);
    if (!box) return null;
    const r = document.createRange(); r.setStart(...pointAt(box, m.start)); r.setEnd(...pointAt(box, m.end)); return r;
  }
  const a = blockPoint(page, m.id, m.start), z = blockPoint(page, m.id, m.end);
  if (!a || !z) return null;
  const r = document.createRange(); r.setStart(...a); r.setEnd(...z); return r;
}

export function openFind(el, ctx, replace) {
  MS.findState.open = true;
  const bar = el.querySelector('#ms-find');
  if (!bar) return;
  bar.hidden = false;
  const sel = String(getSelection() || '').trim();
  const q = bar.querySelector('#f-q');
  if (sel && !sel.includes('\n') && sel.length < 120) { q.value = sel; MS.findState.query = sel; }
  (replace ? bar.querySelector('#f-r') : q).focus();
  q.select();
  refreshFind(el);
}

function refreshFind(el, move = 0) {
  const page = el.querySelector('#page'), bar = el.querySelector('#ms-find');
  if (!page || !bar) return [];
  const matches = findMatches(blocksOf(), MS.findState.query, MS.findState);
  if (!matches.length) MS.findState.at = -1;
  else MS.findState.at = ((MS.findState.at < 0 ? 0 : MS.findState.at + move) % matches.length + matches.length) % matches.length;
  bar.querySelector('#f-count').textContent = MS.findState.query ? (matches.length ? `${MS.findState.at + 1} of ${matches.length}` : 'No matches') : '';
  // Matches are highlighted without taking the selection from the find field.
  if (globalThis.CSS?.highlights && globalThis.Highlight) {
    const ranges = matches.map(m => findRange(page, m)).filter(Boolean);
    CSS.highlights.set('ms-find', new Highlight(...ranges.filter((_, k) => k !== MS.findState.at)));
    const cur = MS.findState.at >= 0 ? ranges[MS.findState.at] : null;
    CSS.highlights.set('ms-find-current', cur ? new Highlight(cur) : new Highlight());
    (cur?.startContainer.nodeType === 1 ? cur.startContainer : cur?.startContainer.parentElement)?.scrollIntoView({ block: 'nearest' });
  }
  return matches;
}

export function wireFind(el, ctx) {
  const bar = el.querySelector('#ms-find');
  if (!bar) return;
  const q = bar.querySelector('#f-q'), rep = bar.querySelector('#f-r');
  q.oninput = () => { MS.findState.query = q.value; MS.findState.at = -1; refreshFind(el); };
  rep.oninput = () => { MS.findState.replace = rep.value; };
  const toggle = (id, key) => { const b = bar.querySelector(id); b.onclick = () => { MS.findState[key] = !MS.findState[key]; b.setAttribute('aria-pressed', String(MS.findState[key])); refreshFind(el); }; };
  toggle('#f-case', 'caseSensitive'); toggle('#f-word', 'wholeWord');
  bar.querySelector('#f-next').onclick = () => refreshFind(el, 1);
  bar.querySelector('#f-prev').onclick = () => refreshFind(el, -1);
  const close = () => {
    MS.findState.open = false; bar.hidden = true;
    CSS.highlights?.delete('ms-find'); CSS.highlights?.delete('ms-find-current');
    const m = findMatches(blocksOf(), MS.findState.query, MS.findState)[MS.findState.at];
    const r = m && findRange(el.querySelector('#page'), m);
    if (r) { el.querySelector('#page').focus({ preventScroll: true }); getSelection().removeAllRanges(); getSelection().addRange(r); }
  };
  bar.querySelector('#f-close')?.addEventListener('click', close);
  bar.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Enter' && e.target === q) { e.preventDefault(); refreshFind(el, e.shiftKey ? -1 : 1); }
  };
  const replace = all => {
    const matches = findMatches(blocksOf(), MS.findState.query, MS.findState);
    if (!matches.length) return;
    const chosen = all ? matches : [matches[Math.max(0, MS.findState.at)]];
    commitDoc(ctx, m => { m.blocks = replaceMatches(m.blocks, chosen, MS.findState.replace); return m; }, null);
    if (!all) MS.findState.at -= 1;
    requestAnimationFrame(() => { const again = el.querySelector('#ms-find'); if (again) { again.hidden = false; refreshFind(el, all ? 0 : 1); } });
  };
  bar.querySelector('#f-one')?.addEventListener('click', () => replace(false));
  bar.querySelector('#f-all').onclick = () => replace(true);
  if (MS.findState.open) refreshFind(el);
}
