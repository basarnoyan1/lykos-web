// A publisher's full text has its own source version and section identifiers.
// A PDF page number is never inferred from its position in the website.
const sha = value => /^[a-f0-9]{64}$/.test(value || '');
const doi = value => String(value || '').trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'').toLowerCase();
const title = value => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function matchesArticle(paper, article) {
  if (!paper || !article) return false;
  let matched = false;
  for (const [left,right] of [[doi(paper.doi),doi(article.doi)], [String(paper.pmid || '').trim(),String(article.pmid || '').trim()]]) {
    if (!left || !right) continue;
    if (left !== right) return false;
    matched = true;
  }
  return matched || Boolean(title(paper.title) && title(paper.title) === title(article.title) && paper.year && article.years?.includes(String(paper.year)));
}
export const hasSavedArticle = paper => sha(paper?.articleSource?.hash) && sha(paper.articleSource.sourceSha256) && matchesArticle(paper, paper.articleSource);
export const currentArticleVersion = (paper, version) => hasSavedArticle(paper) &&
  (version === paper.articleSource.hash || version === paper.articleSource.sourceSha256);
export const articlePath = hash => {
  if (!sha(hash)) throw new Error('Invalid article version');
  return `.lykos/fulltext/web/${hash}.json`;
};

async function storeInFolder(folder, hash, bytes) {
  const { ensureDir } = await import('./project-folder.mjs'), { documentHash } = await import('./files.mjs');
  const path = articlePath(hash);
  await ensureDir(folder, '.lykos/fulltext/web');
  const stat = await folder.stat(path);
  if (!stat.exists) {
    try { await folder.writeBytes(path, bytes); return; }
    catch (e) { if (!(await folder.stat(path)).exists) throw e; }
  }
  if (await documentHash(await folder.read(path)) !== hash) throw new Error('An existing website snapshot has changed');
}

export function websiteSnapshotHashes(papers) {
  const refs = papers.flatMap(p => [p.articleSource,...(p.articleSourceVersions || [])]).filter(Boolean);
  return [...new Set(refs.map(ref => ref.hash))];
}

export async function websiteSnapshotBytes(hash, readRel = null) {
  const path = articlePath(hash), { getFile, documentHash } = await import('./files.mjs');
  let bytes = readRel ? await readRel(path).catch(() => null) : null;
  if (!bytes) {
    const blob = await getFile('sha256:'+hash);
    if (!blob) return null;
    bytes = new Uint8Array(await blob.arrayBuffer());
  }
  if (await documentHash(bytes) !== hash) throw new Error('The stored website article has changed');
  return bytes;
}

export async function copyWebsiteSourcesInto(folder,papers) {
  for (const hash of websiteSnapshotHashes(papers)) {
    const bytes = await websiteSnapshotBytes(hash);
    if (!bytes) throw new Error('The saved website article is unavailable to copy');
    await storeInFolder(folder,hash,bytes);
  }
}

/** Write the snapshot before attaching its compact reference to the still-current record. */
export async function persistArticle(paper, article, current = () => true) {
  if (!matchesArticle(paper, article) || !sha(article.sourceSha256) || !Array.isArray(article.blocks) || !article.blocks.length)
    throw new Error('Website text could not be matched to this record');
  const { activeFolder } = await import('./projects.mjs');
  const { documentHash, putDocumentContent } = await import('./files.mjs');
  if (!current()) throw new Error('The project changed before the website article was stored');
  const folder = activeFolder(), bytes = new TextEncoder().encode(JSON.stringify(article));
  let hash;
  if (folder) {
    hash = await documentHash(bytes);
    await storeInFolder(folder, hash, bytes);
  } else hash = await putDocumentContent(bytes);
  const { sourceSha256, title, doi, pmid, years, version, url, format, journal, articleType } = article;
  return { hash, sourceSha256, title, doi, pmid, years, version, url, format, journal, articleType,
    hasSupplement: article.blocks.some(b => b.kind === 'supplement'),
    pdfHash: paper.pdfHash || null, obtainedAt: new Date().toISOString() };
}

export async function savedArticle(paperId, version) {
  const { get, projectGeneration } = await import('../store.mjs');
  const paper = get().papers?.find(p => p.id === paperId);
  const reference = p => version
    ? [p?.articleSource,...(p?.articleSourceVersions || [])].find(v => v?.hash === version || v?.sourceSha256 === version)
    : p?.articleSource;
  const ref = reference(paper);
  if (!sha(ref?.hash) || !sha(ref.sourceSha256) || !matchesArticle(paper,ref)) return null;
  const generation = projectGeneration(), { hash, sourceSha256 } = ref;
  const { activeFolder } = await import('./projects.mjs');
  const folder = activeFolder();
  const bytes = await websiteSnapshotBytes(hash, folder ? path => folder.read(path) : null);
  if (!bytes) return null;
  const article = JSON.parse(new TextDecoder().decode(bytes));
  const current = get().papers?.find(p => p.id === paperId);
  if (generation !== projectGeneration() || reference(current)?.hash !== hash || article.sourceSha256 !== sourceSha256 || !matchesArticle(current, article))
    throw new Error('The record changed while its website text was being read');
  return { ...article, snapshotSha256:hash };
}

const span = value => Math.min(1000, Math.max(1, parseInt(value,10) || 1));
function columnName(n) {
  let name = '';
  while (n > 0) { n--; name = String.fromCharCode(65+n%26)+name; n = Math.floor(n/26); }
  return name;
}
// Give explicit column positions when a spanning header or rowspan shifts a row.
function tableLines(block) {
  const occupied = [];
  const labels = new Map((block.cells || []).flat().filter(c => c.header && c.id).map(c => [c.id,c.text]));
  const lines = (block.cells || []).map((row, r) => {
    let col = 0;
    return row.map(cell => {
      while (occupied[col] > r) col++;
      const first = col + 1, width = span(cell.colspan), height = span(cell.rowspan);
      for (let i=0; i<width; i++) occupied[col+i] = r+height;
      col += width;
      const headers = String(cell.headers || '').split(/\s+/).map(id => labels.get(id)).filter(Boolean);
      return `[${cell.header ? 'header ' : ''}${columnName(first)}${width > 1 ? '–'+columnName(col) : ''}${height > 1 ? ', spans rows' : ''}${headers.length ? ', '+headers.join(' / ') : ''}] ${cell.text}`;
    }).join(' | ');
  });
  return [block.label, block.caption, ...lines, ...(block.footnotes || []).map(f => f.text)].filter(Boolean);
}
export function articlePassages(article) {
  return (article?.blocks || []).map((block,index) => ({
    locator: String(block.locator || `block-${index+1}`), section: block.section || block.label || '',
    text: block.kind === 'table' ? tableLines(block).join('\n') : String(block.text || ''),
    reviewRequired: !!block.reviewRequired, kind: block.kind, ...(block.resources?.length ? { resources:block.resources } : {})
  })).filter(p => p.kind !== 'reference');
}
