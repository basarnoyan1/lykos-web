import { observeFrameCloseRequest } from './frame-close-request.mjs';

// Parse without a browsing context. Imported resource URLs must never reach the shell,
// even while gathering the list of report items for the presentation editor.
function reportRoot(html) {
  const root = document.implementation.createHTMLDocument('').documentElement;
  root.innerHTML = String(html || '');
  return root;
}

const PASSIVE = new Set(('head body title style main header footer section article aside nav address div span p br hr wbr h1 h2 h3 h4 h5 h6 ' +
  'small strong b em i u s mark sup sub abbr time code pre blockquote q cite kbd samp var bdi bdo ruby rt rp ins del ' +
  'ul ol li dl dt dd details summary figure figcaption img a table caption colgroup col thead tbody tfoot tr th td ' +
  'label input select option optgroup textarea progress meter fieldset legend button picture audio video source track').split(' '));
const ATTRIBUTES = new Set(('id class style title lang dir hidden role tabindex open scope headers colspan rowspan width height alt ' +
  'start reversed value min max step checked disabled readonly selected multiple size for datetime label controls loop muted playsinline ' +
  'preload kind srclang default rows cols placeholder list').split(' '));
const SAFE_INPUT = new Set(['checkbox', 'radio', 'range', 'number', 'text', 'date', 'time', 'search', 'color']);
const HTML_NS = 'http://www.w3.org/1999/xhtml';

function keepAttribute(el, name, value) {
  if (name === 'href') return el.localName === 'a' && value.startsWith('#');
  if (name === 'src') {
    if (el.localName === 'img') return /^data:image\/(?:svg\+xml|png|jpe?g|webp|gif|avif|bmp|x-icon)[;,]/i.test(value);
    if (['audio', 'video', 'source'].includes(el.localName)) return /^data:(?:audio|video)\/[\w.+-]+[;,]/i.test(value);
    return false;
  }
  if (name === 'type') return el.localName === 'input' && SAFE_INPUT.has(value.toLowerCase());
  if (name === 'name') return el.localName === 'input' && el.type === 'radio';
  return ATTRIBUTES.has(name) || name.startsWith('aria-') || name.startsWith('data-');
}

function passiveReport(html) {
  const root = reportRoot(html);
  // Clean before adopting any node. The sandbox disallows scripts, forms, popups and
  // top navigation; the frame's CSP also blocks external CSS imports, fonts and images.
  for (const el of root.querySelectorAll('*')) {
    if (el.namespaceURI !== HTML_NS) {
      if (el.localName === 'svg' && el.namespaceURI === 'http://www.w3.org/2000/svg') {
        // An SVG image retains its vector detail and uses the browser's passive image context.
        const image = root.ownerDocument.createElement('img');
        image.alt = el.getAttribute('aria-label') || el.querySelector('title')?.textContent || '';
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el));
        el.replaceWith(image);
      } else el.remove();
      continue;
    }
    if (el.localName === 'form') { el.replaceWith(...el.childNodes); continue; }
    if (!PASSIVE.has(el.localName) || (el.localName === 'input' && !SAFE_INPUT.has(el.type))) { el.remove(); continue; }
    for (const { name, value } of [...el.attributes]) {
      if (!keepAttribute(el, name, value)) el.removeAttribute(name);
    }
  }
  return root;
}

function titleOf(el) {
  const caption = { details: 'summary', figure: 'figcaption', table: 'caption' }[el.localName];
  return (el.getAttribute('aria-label') || (caption && el.querySelector(':scope > ' + caption)?.textContent)
    || el.getAttribute('alt') || el.getAttribute('title') || '').trim().replace(/\s+/g, ' ');
}

// A disclosure with a table or a figure is one item. A table used to lay out the
// entire notebook is never offered alongside the individual results it contains.
function reportItems(root) {
  const nodes = new Set(), counts = new Map(), unnamed = new Map(), items = [];
  for (const el of root.querySelectorAll('details,figure,table,img')) {
    if (el.hidden || (el.localName === 'img' && !el.hasAttribute('src'))) continue;
    if ((el.localName === 'details' && el.querySelector('details')) || (el.localName === 'table' && el.querySelector('details,table,figure'))) continue;
    let ancestor = el.parentElement;
    while (ancestor && !nodes.has(ancestor)) ancestor = ancestor.parentElement;
    if (ancestor) continue;
    const kind = ({ details: 'Section', figure: 'Figure', img: 'Figure', table: 'Table' })[el.localName];
    const index = (unnamed.get(kind) || 0) + 1;
    unnamed.set(kind, index);
    const title = titleOf(el) || kind + ' ' + index;
    const base = el.id ? 'id:' + el.id : kind + ':' + title;
    const occurrence = (counts.get(base) || 0) + 1;
    counts.set(base, occurrence);
    nodes.add(el);
    items.push({ el, title, id: JSON.stringify([base, occurrence]) });
  }
  return items;
}

export function presentationHtmlEntries(html) {
  if (!html || typeof document === 'undefined') return [];
  return reportItems(passiveReport(html)).map(({ id, title }) => ({ id, title }));
}

const CONTROLS_CSS = new URL('../presentation.css', import.meta.url).href;

const FRAME_PAGE = `<!doctype html><html><head><link rel="stylesheet" href="${CONTROLS_CSS}"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:"><meta name="referrer" content="no-referrer"></head><body></body></html>`;

function imageZoom(doc) {
  for (const image of doc.querySelectorAll('img[src]')) {
    if (image.closest('a[href],label,summary,button')) continue;
    const zoom = doc.createElement('details'), action = doc.createElement('summary');
    zoom.className = 'lykos-report-image';
    action.title = 'Enlarge or reduce figure';
    action.setAttribute('aria-label', image.alt ? 'Figure zoom, ' + image.alt : 'Figure zoom');
    image.replaceWith(zoom);
    action.append(image);
    zoom.append(action);
  }
}

function reportControl(doc, item, label, activate) {
  const control = doc.createElement('details'), action = doc.createElement('summary');
  control.className = 'lykos-report-source';
  action.textContent = label;
  control.append(action);
  if (!item) doc.body.prepend(control);
  else if (item.localName === 'details') {
    const summary = item.querySelector(':scope > summary');
    if (summary) summary.after(control);
    else item.append(control);
  }
  else if (item.localName === 'table') item.before(control);
  else item.after(control);

  // WebKit disables script event listeners inside a scriptless frame. A native
  // disclosure works with both keyboard and pointer; its state is observed by the shell.
  const observer = new MutationObserver(() => {
    if (!control.open) return;
    control.open = false;
    activate(() => { action.focus(); });
  });
  observer.observe(control, { attributes: true, attributeFilter: ['open'] });
  return observer;
}

// Layout tables and merged headers cannot be faithfully represented by a row reader.
function tableParts(table) {
  if (['none', 'presentation'].includes(table.getAttribute('role')) || table.closest('[hidden]') ||
    table.querySelector('table,details,figure,input,textarea,select,img,button,[hidden]')) return null;
  const [head, ...body] = table.rows;
  if (!head?.cells.length || !body.length) return null;
  if (table.tHead ? table.tHead.rows.length !== 1 : ![...head.cells].every(cell => cell.localName === 'th')) return null;
  const width = head.cells.length;
  if (![head, ...body].every(row => row.cells.length === width && [...row.cells].every(cell => cell.colSpan === 1 && cell.rowSpan === 1))) return null;
  return { head, body };
}

function tableContent(table, { head, body }) {
  const section = table.closest('details,figure');
  const title = titleOf(table) || (section && titleOf(section)) || 'Table';
  const values = row => Array.from(row.cells, cell => (cell.innerText || cell.textContent).trim().replace(/\s+/g, ' '));
  return { title, columns: values(head), rows: body.map(values) };
}

export function presentationReportContent(html, matches = []) {
  const root = passiveReport(html);
  const entryNodes = new Map(reportItems(root).map(({ id, el }) => [el, id]));
  const extractedNodes = new Map();
  // Preserve word boundaries in the detached document without importing its markup or CSS.
  for (const br of root.querySelectorAll('td br,th br')) br.replaceWith(root.ownerDocument.createTextNode(' '));
  for (const node of root.querySelectorAll('img[src],table')) {
    if (node.closest('[hidden]')) continue;
    if (node.localName === 'img') {
      const section = node.closest('figure,details');
      const title = titleOf(node) || (section && titleOf(section)) || 'Figure';
      extractedNodes.set(node, { kind: 'figure', title, image: node.getAttribute('src') });
    } else {
      const parts = tableParts(node);
      if (parts) extractedNodes.set(node, { kind: 'table', ...tableContent(node, parts) });
    }
  }
  const items = [...extractedNodes.values()];
  if (!items.length) return items;

  const itemsByEntry = new Map();
  for (const [node, item] of extractedNodes) {
    let entry = node;
    while (entry && !entryNodes.has(entry)) entry = entry.parentElement;
    if (entry && !itemsByEntry.has(entryNodes.get(entry))) itemsByEntry.set(entryNodes.get(entry), item);
  }
  for (const match of matches) {
    if (!match?.sourceKey) continue;
    const item = itemsByEntry.get(match.entryId) || items[0];
    (item.matches ||= []).push(match);
  }
  return items;
}

function exploreTables(doc, onTable) {
  const controls = [];
  for (const table of doc.querySelectorAll('table')) {
    const parts = tableParts(table);
    if (parts) controls.push(reportControl(doc, table, 'Explore table', returnFocus =>
      onTable(tableContent(table, parts), returnFocus)));
  }
  return controls;
}

export function mountPresentationHtml(host, { html, title, matches = [], onMatch, onTable, onExit }) {
  const frame = host.ownerDocument.createElement('iframe');
  frame.className = 'presentation-report-frame';
  frame.title = title || 'HTML report';
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.referrerPolicy = 'no-referrer';
  host.replaceChildren(frame);
  // No frame navigation, including to blob or srcdoc. The blank frame works under
  // the desktop policy frame-src 'none'. Only the app-authored shell is written as HTML.
  const doc = frame.contentDocument;
  doc.open();
  doc.write(FRAME_PAGE);
  doc.close();
  const report = passiveReport(html);
  for (const style of report.querySelectorAll('head > style')) doc.head.append(doc.adoptNode(style));
  const body = report.querySelector('body');
  if (body && (body.querySelector('img[src],table,video,audio,input,textarea,select') || body.textContent.trim())) {
    doc.body.replaceWith(doc.adoptNode(body));
  } else doc.body.textContent = 'This HTML report has no content to display.';
  const theme = getComputedStyle(host.ownerDocument.documentElement).colorScheme;
  if (theme === 'dark' || theme === 'light') doc.documentElement.dataset.theme = theme;
  doc.documentElement.lang = host.ownerDocument.documentElement.lang;
  const entries = new Map(reportItems(doc.body).map(({ id, el }) => [id, el]));
  const observers = onTable ? exploreTables(doc, onTable) : [];
  if (onMatch) for (const match of matches) {
    const item = entries.get(match.entryId);
    if (item || !match.entryId) {
      const label = match.sourceLabel ? 'View ' + match.sourceLabel : 'View linked source';
      observers.push(reportControl(doc, item, label, returnFocus => onMatch(match, returnFocus)));
    }
  }
  imageZoom(doc);
  const stopEscape = onExit && observeFrameCloseRequest(doc, onExit);
  return () => { observers.forEach(observer => observer.disconnect()); stopEscape?.(); frame.remove(); };
}
