import { lib_text$esc as esc } from "../boot.mjs";

const spanAttr = (name,value) => /^\d{1,3}$/.test(value) && Number(value) > 1 ? ` ${name}="${Number(value)}"` : '';
export function articleBodyHtml(article) {
  return article.blocks.map((block,index) => {
    const locator = esc(block.locator || `block-${index+1}`), at = `data-article-locator="${locator}" tabindex="-1"`;
    if (block.kind === 'heading') return `<h2 ${at}>${esc(block.text)}</h2>`;
    if (block.kind !== 'table') {
      const review = block.reviewRequired ? ` <span class="meta">${block.kind === 'supplement' ? 'Check the supplement.' : 'Visual review required.'}</span>` : '';
      return `<p ${at}>${esc(block.text || '')}${review}</p>`;
    }
    // The legacy preview stored rows of strings. Matched snapshots retain every cell and header span.
    const cells = block.cells || (block.rows || []).map(row => row.map(text => ({text})));
    const rows = cells.map(row => `<tr>${row.map(c => {
      const tag = c.header ? 'th' : 'td';
      return `<${tag}${spanAttr('rowspan',c.rowspan)}${spanAttr('colspan',c.colspan)}>${esc(c.text)}</${tag}>`;
    }).join('')}</tr>`).join('');
    return `<div class="article-table" ${at}><table><caption>${esc([block.label,block.caption].filter(Boolean).join(' '))}</caption>${rows}</table>${!cells.length || block.reviewRequired ? '<p>Image table requires visual review.</p>' : ''}${(block.footnotes || []).map(f => `<p>${esc(f.text)}</p>`).join('')}</div>`;
  }).join('');
}
