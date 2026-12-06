// The Export evidence page's frame (docs/Evidence_Checks.md, "Export and counts"): a standalone HTML document, plain and without a
// stylesheet, that reads outside the app. views/evidence-export.mjs draws the checks' cards into it. Pure.
import { lib_text$esc as esc } from "../boot.mjs";

/** The page: its title as the document's title and heading, a line under it, and the checks' sections (HTML) between rules. */
export const evidencePage = ({ title, line = '', sections = [] }) =>
  `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><h1>${esc(title)}</h1>${line ? `<p>${esc(line)}</p>` : ''}${sections.join('<hr>')}`;
