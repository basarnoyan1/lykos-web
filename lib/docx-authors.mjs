// Comments and tracked changes in a Word document: who made them and what the comments say (the Comments and authors page,
// comments.html). Everything happens in the browser; nothing leaves it.
//
// Where Word keeps the names:
//  - a comment: word/comments.xml, <w:comment w:id w:author w:initials w:date>, its text in paragraphs of its own. A reply and the
//    Resolved flag are in word/commentsExtended.xml (w15:commentEx), keyed by the w14:paraId of the comment's last paragraph, which
//    an edit of the text therefore keeps on the last paragraph (commentsIds.xml keys by the same id);
//  - a tracked change: w:author on w:ins, w:del, w:moveFrom, w:moveTo and their range starts, the property changes (w:rPrChange,
//    w:pPrChange, w:sectPrChange, the table ones), w:numberingChange and the cell changes, in every story part: the document, headers,
//    footers, footnotes, endnotes and the comments themselves;
//  - the people Word has met: word/people.xml, <w15:person w15:author> with the account it signed in with (w15:presenceInfo);
//  - the file's own properties: docProps/core.xml, dc:creator and cp:lastModifiedBy.
// The scan reads them into a plain model; the page edits the model (a comment's text, one item's author, or a name everywhere,
// renameEverywhere) and writeReview writes the edited model back, changing only the attributes and comments that differ.
import { entries, read } from './unzip.mjs';
import { zip } from './zip.mjs';
import { lib_text$escXml as escXml } from "../boot.mjs";

// ---- the package ------------------------------------------------------------------------------------------------------------------
/** A .docx as `{ files: [{ name, data }], text(name) }`, every entry kept in its order. */
export async function openPackage(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const files = [];
  for (const e of entries(buf).filter(x => !x.name.endsWith('/'))) files.push({ name: e.name, data: await read(buf, e) });
  if (!files.some(f => f.name === 'word/document.xml')) throw new Error('This file is not a Word document (.docx).');
  const dec = new TextDecoder();
  return { files, text: name => { const f = files.find(x => x.name === name); return f ? (typeof f.data === 'string' ? f.data : dec.decode(f.data)) : null; } };
}

// ---- text -------------------------------------------------------------------------------------------------------------------------
const unxml = s => s.replace(/&(lt|gt|quot|apos|amp|#x[0-9a-f]+|#\d+);/gi, (m, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e.toLowerCase()]
  ?? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))));
// characters XML 1.0 cannot hold (a pasted control character would make Word refuse the file)
const clean = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
const xmlText = s => escXml(clean(s));
const xmlAttr = xmlText;

/** The words of a piece of WordprocessingML: text and deleted text, a tab as a tab, a break or a paragraph's end as a new line, a picture as [picture]. */
export function wordsOf(x) {
  const body = x.replace(/<w:(pPr|rPr)\b[^>]*>[\s\S]*?<\/w:\1>/g, '').replace(/<w:(pPr|rPr)\b[^>]*\/>/g, '');
  let out = '';
  for (const m of body.matchAll(/<w:(t|delText)(?:\s[^>]*)?>([^<]*)<\/w:\1>|<w:(?:tab|ptab)\b[^>]*\/>|<w:(?:br|cr)\b[^>]*\/>|<\/w:p>|<w:(?:drawing|pict|object)\b/g)) {
    if (m[1]) out += unxml(m[2]);
    else if (/^<w:(drawing|pict|object)/.test(m[0])) out += ' [picture] ';
    else if (/^<w:p?tab/.test(m[0])) out += '\t';
    else out += '\n';
  }
  return out;
}
const oneLine = (s, max = 200) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };

// ---- attributes -------------------------------------------------------------------------------------------------------------------
const attrOf = (attrs, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(attrs); return m ? unxml(m[2] ?? m[3]) : null; };
const withAttr = (tag, name, value) => {
  const re = new RegExp(`(\\s${name}\\s*=\\s*)("[^"]*"|'[^']*')`);
  if (re.test(tag)) return tag.replace(re, (m, a) => `${a}"${xmlAttr(value)}"`);
  return tag.replace(/(\s*\/?>)$/, ` ${name}="${xmlAttr(value)}"$1`);
};

// ---- parts ------------------------------------------------------------------------------------------------------------------------
/** The parts that hold text and so tracked changes: the document, headers, footers, footnotes, endnotes, comments, the glossary. */
export const storyPart = name => /^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/.test(name) || name === 'word/glossary/document.xml';
const PART_LABELS = [[/document\.xml$/, 'Text'], [/header/, 'Header'], [/footer/, 'Footer'], [/footnotes/, 'Footnote'], [/endnotes/, 'Endnote'], [/comments/, 'Comment']];
export const partLabel = name => (name.startsWith('word/glossary/') ? 'Building blocks' : PART_LABELS.find(([re]) => re.test(name))?.[1] || name);

// Every opening (or empty) tag in the w: namespace with its attributes. Used by the scan and the writer alike, so the nth tag that
// carries w:author is the same tag in both.
const TAG = /<(w:[A-Za-z]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
const authored = (name, attrs) => name !== 'w:comment' && /\sw:author\s*=/.test(attrs);

const KINDS = {
  'w:ins': 'Inserted', 'w:del': 'Deleted', 'w:moveFrom': 'Moved from', 'w:moveTo': 'Moved to',
  'w:moveFromRangeStart': 'Move (start of moved text)', 'w:moveToRangeStart': 'Move (where it went)',
  'w:rPrChange': 'Formatted', 'w:pPrChange': 'Paragraph formatted', 'w:sectPrChange': 'Section formatted',
  'w:tblPrChange': 'Table formatted', 'w:tblPrExChange': 'Table formatted', 'w:tblGridChange': 'Table columns changed',
  'w:trPrChange': 'Row formatted', 'w:tcPrChange': 'Cell formatted', 'w:numberingChange': 'Numbering changed',
  'w:cellIns': 'Cell inserted', 'w:cellDel': 'Cell deleted', 'w:cellMerge': 'Cells merged',
};
/** The kinds a list can filter by, in a fixed order: insertions, deletions, moves, formatting, the rest. */
export const KIND_GROUPS = [['ins', 'Insertions'], ['del', 'Deletions'], ['move', 'Moves'], ['format', 'Formatting'], ['other', 'Other']];
const groupOf = tag => (tag === 'w:ins' ? 'ins' : tag === 'w:del' ? 'del' : /^w:move/.test(tag) ? 'move' : /PrChange$|GridChange$/.test(tag) ? 'format' : 'other');

const inRowProps = (s, at) => s.lastIndexOf('<w:trPr', at) > s.lastIndexOf('</w:trPr>', at);
const lastOpen = (s, pos, name) => Math.max(s.lastIndexOf(`<${name}>`, pos), s.lastIndexOf(`<${name} `, pos));
/** What a change is about, as words: its own text, or for a property change the run or paragraph it formats. */
function changeText(s, tag, at, end, empty) {
  if (!empty && /^w:(ins|del|moveFrom|moveTo)$/.test(tag)) {
    const close = s.indexOf(`</${tag}>`, end);
    if (close > 0) return wordsOf(s.slice(end, close));
  }
  if (empty && /^w:(ins|del)$/.test(tag) && inRowProps(s, at)) {
    const r = lastOpen(s, at, 'w:tr'), e = s.indexOf('</w:tr>', at);
    return r >= 0 && e > 0 ? wordsOf(s.slice(r, e)) : '';
  }
  if (tag === 'w:rPrChange' || tag === 'w:pPrChange' || (empty && /^w:(ins|del)$/.test(tag))) {
    const p = lastOpen(s, at, 'w:p'), r = lastOpen(s, at, 'w:r');
    // a run's formatting: the run; a paragraph's (or its mark's): the paragraph
    if (tag === 'w:rPrChange' && r > p) { const e = s.indexOf('</w:r>', at); return e > 0 ? wordsOf(s.slice(r, e)) : ''; }
    if (p >= 0) { const e = s.indexOf('</w:p>', at); return e > 0 ? wordsOf(s.slice(p, e)) : ''; }
  }
  return '';
}
function kindOf(s, tag, at, empty) {
  if (empty && (tag === 'w:ins' || tag === 'w:del')) {
    const inRow = inRowProps(s, at);
    const verb = tag === 'w:ins' ? 'inserted' : 'deleted';
    return inRow ? `Row ${verb}` : `Paragraph mark ${verb}`;
  }
  return KINDS[tag] || 'Changed';
}

// ---- the scan ---------------------------------------------------------------------------------------------------------------------
/**
 * The document's comments, tracked changes and the names on them.
 *   comments  [{ id, author, initials, date, text, rich, anchor, part, parent (a comment id), done, order }] in the order of comments.xml
 *   changes   [{ key, part, where, tag, kind, group, author, date, text }], key = "part#n": the nth tag of that part that carries w:author
 *   people    the names in people.xml;  props { creator, lastModifiedBy } from docProps/core.xml
 */
export function scanReview(pkg) {
  const comments = [], changes = [], anchors = new Map();
  const xml = pkg.text('word/comments.xml');
  if (xml) {
    let order = 0;
    for (const m of xml.matchAll(/<w:comment(?=[\s>/])((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(?:\/>|>([\s\S]*?)<\/w:comment>)/g)) {
      const a = m[1], inner = m[2] || '';
      const ids = [...inner.matchAll(/<w:p\b[^>]*\sw14:paraId="([^"]+)"/g)].map(x => x[1]);
      comments.push({ id: attrOf(a, 'w:id') ?? String(order), author: attrOf(a, 'w:author') ?? '', initials: attrOf(a, 'w:initials') ?? '',
        date: attrOf(a, 'w:date') ?? '', text: wordsOf(inner).replace(/\n+$/, ''), paraId: ids[ids.length - 1] || '', order: order++,
        rich: /<w:(tbl|drawing|pict|object|hyperlink|fldSimple|instrText|fldChar|sdt|footnoteReference|ins|del)\b/.test(inner),
        part: '', anchor: '', parent: '', done: false });
    }
  }
  const ext = pkg.text('word/commentsExtended.xml');
  if (ext && comments.length) {
    const byPara = new Map(comments.filter(c => c.paraId).map(c => [c.paraId, c]));
    for (const m of ext.matchAll(/<w15:commentEx\b([^>]*)\/?>/g)) {
      const c = byPara.get(attrOf(m[1], 'w15:paraId'));
      if (!c) continue;
      const parent = byPara.get(attrOf(m[1], 'w15:paraIdParent'));
      if (parent) c.parent = parent.id;
      c.done = attrOf(m[1], 'w15:done') === '1';
    }
  }
  for (const f of pkg.files) {
    if (!storyPart(f.name)) continue;
    const s = pkg.text(f.name);
    if (f.name !== 'word/comments.xml') {
      const starts = new Map();
      for (const m of s.matchAll(/<w:commentRange(Start|End)\b[^>]*\sw:id="([^"]+)"[^>]*\/?>/g)) {
        if (m[1] === 'Start') starts.set(m[2], m.index + m[0].length);
        else if (starts.has(m[2]) && !anchors.has(m[2])) anchors.set(m[2], { part: f.name, text: oneLine(wordsOf(s.slice(starts.get(m[2]), m.index)), 300) });
      }
      for (const m of s.matchAll(/<w:commentReference\b[^>]*\sw:id="([^"]+)"/g)) if (!anchors.has(m[1])) anchors.set(m[1], { part: f.name, text: '' });
    }
    let n = 0;
    for (const m of s.matchAll(TAG)) {
      if (!authored(m[1], m[2])) continue;
      const key = `${f.name}#${n++}`, empty = m[3] === '/', end = m.index + m[0].length;
      changes.push({ key, part: f.name, where: partLabel(f.name), tag: m[1], kind: kindOf(s, m[1], m.index, empty), group: groupOf(m[1]),
        author: attrOf(m[2], 'w:author') ?? '', date: attrOf(m[2], 'w:date') ?? '', text: oneLine(changeText(s, m[1], m.index, end, empty)) });
    }
  }
  for (const c of comments) { const a = anchors.get(c.id); if (a) { c.anchor = a.text; c.part = a.part; } delete c.paraId; }
  const people = [...(pkg.text('word/people.xml') || '').matchAll(/<w15:person\b[^>]*\sw15:author="([^"]*)"/g)].map(m => unxml(m[1]));
  const core = pkg.text('docProps/core.xml') || '';
  const prop = name => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([^<]*)</${name}>`).exec(core); return m ? unxml(m[1]) : ''; };
  return { comments, changes, people, props: { creator: prop('dc:creator'), lastModifiedBy: prop('cp:lastModifiedBy') } };
}

// ---- the names --------------------------------------------------------------------------------------------------------------------
/** Initials as Word makes them from a name: the first letter of each word, at most three ("Ege Anıl Uçar" → "EAU"). */
export const initialsOf = name => String(name || '').trim().split(/[\s.\-_]+/).filter(Boolean).slice(0, 3).map(w => w[0].toLocaleUpperCase('tr')).join('');

/** Every name in the model with what carries it: `[{ name, comments, changes, props, people }]`, most items first. */
export function authorsOf(model) {
  const by = new Map();
  const at = name => { if (!by.has(name)) by.set(name, { name, comments: 0, changes: 0, props: 0, people: 0, initials: new Set() }); return by.get(name); };
  for (const c of model.comments) { const a = at(c.author); a.comments++; if (c.initials) a.initials.add(c.initials); }
  for (const c of model.changes) at(c.author).changes++;
  for (const k of ['creator', 'lastModifiedBy']) if (model.props[k]) at(model.props[k]).props++;
  for (const p of model.people) at(p).people++;
  return [...by.values()].map(a => ({ ...a, initials: [...a.initials] }))
    .sort((x, y) => (y.comments + y.changes) - (x.comments + x.changes) || x.name.localeCompare(y.name));
}

/**
 * A name replaced everywhere in the model: every comment and tracked change by `from`, the file's creator and last editor, and the
 * person in people.xml. Comments by `from` take `initials` (or the new name's own). Answers the number of places changed.
 */
export function renameEverywhere(model, from, to, { initials = '' } = {}) {
  to = clean(to).trim();
  if (!to || to === from) return 0;
  const ini = clean(initials).trim() || initialsOf(to);
  let n = 0;
  for (const c of model.comments) if (c.author === from) { c.author = to; c.initials = ini; n++; }
  for (const c of model.changes) if (c.author === from) { c.author = to; n++; }
  for (const k of ['creator', 'lastModifiedBy']) if (model.props[k] === from) { model.props[k] = to; n++; }
  if (model.people.includes(from)) { model.people = [...new Set(model.people.map(p => (p === from ? to : p)))]; n++; }
  model.renamed = { ...(model.renamed || {}) };
  // keyed by the name in the file: a name renamed twice goes straight to the last one
  for (const [k, v] of Object.entries(model.renamed)) if (v === from) model.renamed[k] = to;
  model.renamed[from] = to;
  return n;
}

/** What differs between the scanned model and the edited one: `{ comments, changes, props, people }` counts. */
export function editsOf(before, after) {
  const prior = new Map(before.comments.map(c => [c.id, c]));
  let comments = 0, changes = 0, props = 0;
  for (const c of after.comments) { const b = prior.get(c.id); if (b && (b.text !== c.text || b.author !== c.author || b.initials !== c.initials)) comments++; }
  for (let i = 0; i < after.changes.length; i++) if (after.changes[i].author !== before.changes[i]?.author) changes++;
  for (const k of ['creator', 'lastModifiedBy']) if (after.props[k] !== before.props[k]) props++;
  const people = after.people.join('\n') !== before.people.join('\n') ? 1 : 0;
  return { comments, changes, props, people, total: comments + changes + props + people };
}

// ---- writing ----------------------------------------------------------------------------------------------------------------------
const PARA = /<w:p\b(?:[^>]*?\/>|[^>]*>[\s\S]*?<\/w:p>)/g;
const textRun = (rPr, line) => {
  if (!line) return '';
  const bits = line.split('\t').map((t, i) => `${i ? '<w:tab/>' : ''}${t ? `<w:t xml:space="preserve">${xmlText(t)}</w:t>` : ''}`).join('');
  return `<w:r>${rPr}${bits}</w:r>`;
};
/**
 * A comment's inner XML with new text, a line a paragraph. Each paragraph keeps the properties of the one it replaces; the last keeps
 * the last one's w14:paraId (replies and Resolved hang on it), the first keeps the comment's mark (w:annotationRef), and the text takes
 * the formatting of the comment's first run of text. A paragraph added beyond the old ones copies the first without its ids.
 */
export function commentInner(inner, text) {
  const paras = [...inner.matchAll(PARA)];
  const lines = clean(text).replace(/\r\n?/g, '\n').split('\n');
  const head = paras.length ? inner.slice(0, paras[0].index) : '';
  const tail = paras.length ? inner.slice(paras[paras.length - 1].index + paras[paras.length - 1][0].length) : '';
  const runs = [...inner.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)];
  const textRunXml = runs.find(r => /<w:t\b/.test(r[1]))?.[1] || '';
  const rPr = (/^\s*(<w:rPr\b[^>]*\/>|<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>)/.exec(textRunXml) || [])[1] || '';
  const mark = runs.find(r => /<w:annotationRef\b/.test(r[1]))?.[0] || '';
  const parts = (p, ids) => {
    const open = /^<w:p\b[^>]*?(\/?)>/.exec(p || '<w:p>');
    let tag = open[0].replace(/\/>$/, '>');
    if (!ids) tag = tag.replace(/\s+w14:(paraId|textId)="[^"]*"/g, '');
    const pPr = (/<w:pPr\b[^>]*\/>|<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/.exec(open[1] ? '' : p || '') || [''])[0];
    return { tag, pPr };
  };
  const out = lines.map((line, j) => {
    const last = j === lines.length - 1;
    const src = last ? paras[paras.length - 1]?.[0] : j < paras.length - 1 ? paras[j][0] : paras[0]?.[0];
    const { tag, pPr } = parts(src, last || j < paras.length - 1);
    return `${tag}${pPr}${j === 0 ? mark : ''}${textRun(rPr, line)}</w:p>`;
  });
  return head + out.join('') + tail;
}

/**
 * The edited model written into the package: a .docx Blob. `before` is the model as scanned, `after` the edited copy; only what
 * differs is written, so a file opened and saved unchanged keeps every part's bytes but the archive's.
 */
export async function writeReview(pkg, before, after) {
  const files = pkg.files.map(f => ({ ...f }));
  const put = (name, data) => { const f = files.find(x => x.name === name); if (f) f.data = data; };
  const changed = new Map();
  after.changes.forEach((c, i) => { if (c.author !== before.changes[i]?.author) changed.set(c.key, c.author); });
  const prior = new Map(before.comments.map(c => [c.id, c]));
  const edited = new Map(after.comments.filter(c => { const b = prior.get(c.id); return b && (b.text !== c.text || b.author !== c.author || b.initials !== c.initials); }).map(c => [c.id, c]));
  for (const f of pkg.files) {
    if (!storyPart(f.name)) continue;
    const s = pkg.text(f.name);
    let n = 0, dirty = false;
    let out = s.replace(TAG, (m, name, attrs) => {
      if (!authored(name, attrs)) return m;
      const to = changed.get(`${f.name}#${n++}`);
      if (to === undefined) return m;
      dirty = true;
      return withAttr(m, 'w:author', to);
    });
    if (f.name === 'word/comments.xml' && edited.size) {
      let order = 0;
      out = out.replace(/<w:comment(?=[\s>/])((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/>|>([\s\S]*?)<\/w:comment>)/g, (m, a, body, inner) => {
        const id = attrOf(a, 'w:id') ?? String(order);
        order++;
        const c = edited.get(id), b = prior.get(id);
        if (!c) return m;
        dirty = true;
        let open = `<w:comment${a}>`;
        if (c.author !== b.author) open = withAttr(open, 'w:author', c.author);
        if (c.initials !== b.initials) open = withAttr(open, 'w:initials', c.initials);
        const content = c.text !== b.text ? commentInner(inner || '', c.text) : inner || '';
        return `${open}${content}</w:comment>`;
      });
    }
    if (dirty) put(f.name, out);
  }
  const renamed = after.renamed || {};
  const people = pkg.text('word/people.xml');
  if (people && after.people.join('\n') !== before.people.join('\n')) {
    const seen = new Set();
    put('word/people.xml', people.replace(/<w15:person\b([^>]*?)(?:\/>|>([\s\S]*?)<\/w15:person>)/g, (m, a) => {
      const name = attrOf(a, 'w15:author') ?? '';
      const to = renamed[name] ?? name;
      if (seen.has(to)) return '';
      seen.add(to);
      if (to === name) return m;
      // the account Word signed in with belongs to the old name: a renamed person keeps only the name
      return `<w15:person w15:author="${xmlAttr(to)}"/>`;
    }));
  }
  const core = pkg.text('docProps/core.xml');
  if (core && (after.props.creator !== before.props.creator || after.props.lastModifiedBy !== before.props.lastModifiedBy)) {
    let out = core;
    for (const [k, tag] of [['creator', 'dc:creator'], ['lastModifiedBy', 'cp:lastModifiedBy']]) {
      if (after.props[k] === before.props[k]) continue;
      out = out.replace(new RegExp(`(<${tag}(?:\\s[^>]*)?>)[^<]*(</${tag}>)`), (m, o, c) => `${o}${xmlText(after.props[k])}${c}`);
    }
    put('docProps/core.xml', out);
  }
  return zip(files);
}

/** A deep copy of a model, for editing beside the scanned one. */
export const copyModel = m => ({ comments: m.comments.map(c => ({ ...c })), changes: m.changes.map(c => ({ ...c })), people: [...m.people], props: { ...m.props }, renamed: { ...(m.renamed || {}) } });
