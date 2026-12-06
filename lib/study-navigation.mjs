import { store$get as get } from "../boot.mjs";
import { getBytes } from './files.mjs';

/** Whether a document can be opened without retrieving one. */
export const hasDocument = async p => Boolean(p.pdf || p.pdfRel || p.pdfRetrieval?.status === 'preview' || await getBytes(p.id).catch(() => null));

/**
 * Open a study: its record first. A locator (an evidence link, a highlighted
 * quote) goes straight to that place in the document when there is one.
 */
export async function openStudy(ctx, paperId, locator = null) {
  const p = (get().papers || []).find(x => x.id === paperId);
  if (!p) return;
  // A named study shows what the project knows about it first; the document
  // opens from there. Evidence links carry a locator and go straight to the page.
  if (locator) {
    if (p.pdf || p.pdfRel || p.pdfRetrieval?.status === 'preview' || await getBytes(paperId).catch(() => null)) { ctx.openDocument(paperId, locator); return; }
  }
  ctx.showStudy(paperId, await hasDocument(p));
}

/** Wire every study cell in a container. */
export function wireStudies(el, ctx) {
  el.querySelectorAll('[data-open]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    openStudy(ctx, b.dataset.open);
  });
}
