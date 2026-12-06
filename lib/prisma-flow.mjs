// PRISMA 2020 flow diagram as self-contained SVG.
//
// Replaces the PRISMA2020 R package, which costs 95 R packages / 78 MB and
// drags in shiny, rmarkdown, rio, readxl and visNetwork to draw a fixed-layout
// box diagram. It also cannot emit a bitmap (rsvg is absent from the wasm repo)
// and needs a browser engine to run at all. See plan section 4.6.
//
// Counts come from the app's own reconciled state (plan K1). Field names match
// PRISMA2020's CSV contract so existing data maps across unchanged.
//
// The diagram is laid out once (prismaFlowScene: the bands, title strips, arrows and boxes with their wrapped lines) and written
// from that layout as SVG (prismaFlow) or as an editable PowerPoint file (prismaFlowPptx, lib/flow-pptx.mjs): journals that ask
// for the flow diagram in an editable format get the same boxes, numbers and arrows as shapes.
import { svgRoot, wrapText, measure } from './figure-draw.mjs';
import { figureTokens } from './figure-style.mjs';
import { flowGeometry, flowLines, flowBox, flowBand, flowTitle, flowArrow, flowPath, flowMarker } from './flow-draw.mjs';

const PADX = 8, PADY = 9;
const GAP_X = 26, GAP_Y = 30, PAD = 20;
const W_PREV = 210, W_MAIN = 250, W_EXCL = 250, W_OTHER = 250, W_OEXCL = 250;   // the other-methods column as wide as the main one: its reasons fit a line
const SIDEBAR_W = 30, SIDEBAR_GAP = 14;

const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// counts as the template prints them ("(n = 3478)"), or with thousands separated ("(n = 3,478)") when a journal's style asks (opts.thousands)
let grouped = false;
const n = v => `(n = ${v == null ? 'NA' : grouped && /^\d{4,}$/.test(String(v)) ? Number(v).toLocaleString('en-US') : v})`;
const has = v => v != null && v !== '';
/**
 * A box's count lines by the template's rule: the PRISMA 2020 template asks authors to delete the lines that do not apply to
 * their review (registers, automation tools, websites, organisations, reports of included studies), so a line marked optional
 * is drawn only when it has a count. A required line keeps "(n = NA)", and a box with no count at all keeps its template lines.
 * Rows are [text, value, optional, extra lines under it].
 */
function countLines(rows) {
  const any = rows.some(([, v]) => has(v));
  return rows.filter(([, v, optional]) => !optional || has(v) || !any).flatMap(([text, v, , extra = []]) => [extra.length ? { t: `${text} ${n(v)}`, bold: true } : `${text} ${n(v)}`, ...extra]);
}

/** "Peer review, 2; Trial register, 1" -> count rows [label, count, optional] for countLines. */
function sourceRows(raw) {
  return String(raw ?? '').split(';').filter(part => part.trim()).map(part => {
    const i = part.lastIndexOf(','), count = i < 0 ? '' : part.slice(i + 1).trim();
    return [(i < 0 ? part : part.slice(0, i)).trim(), /^\d+$/.test(count) ? count : 'NA', true];
  });
}

/** "Reason1, 4; Reason2, 7" -> ["Reason1 (n = 4)", "Reason2 (n = 7)"] */
function reasons(raw) {
  if (raw == null || raw === '') return [];
  // A trailing or doubled ";" is no entry of its own.
  return String(raw).split(';').filter(part => part.trim()).map(part => {
    const i = part.lastIndexOf(',');
    if (i < 0) return `${part.trim()} ${n('NA')}`;
    const raw = part.slice(i + 1).trim();
    // a non-numeric count is not a count; show NA rather than echo the text
    const count = /^-?\d+$/.test(raw) ? raw : 'NA';
    return `${part.slice(0, i).trim()} ${n(count)}`;
  });
}

// The layout in px at 11 px type; the house style scales it to its own label size (flow-draw.mjs flowGeometry).
const LAYOUT = { PADX, PADY, GAP_X, GAP_Y, PAD, W_PREV, W_MAIN, W_EXCL, W_OTHER, W_OEXCL, SIDEBAR_W, SIDEBAR_GAP, TITLE_H: 30, MIN_H: 38 };
const columnCount = ({ previous, other }) => 2 + (other ? 2 : 0) + (previous ? 1 : 0);
/** The canvas width of a layout (in the tokens' unit, after flowGeometry). */
const canvasWidth = (G, { previous, other }) => 2 * G.PAD + G.SIDEBAR_W + G.SIDEBAR_GAP + G.W_MAIN + G.W_EXCL + (other ? G.W_OTHER + G.W_OEXCL : 0) + (previous ? G.W_PREV : 0) + G.GAP_X * (columnCount({ previous, other }) - 1);
const unitsPerInch = ts => (ts.unit === 'pt' ? 72 : 96);
/**
 * The portrait layout (display-item checks amendment, 2 Nov 2026): the same rows and columns of the PRISMA 2020 template, each box narrower
 * and its text wrapped, so the whole flow fits a journal's page width (Neurology 6.8 in) at the house label size (8 pt). Gaps and the phase
 * bands are tighter; every arm keeps its two columns, and its boxes share the width left, the main column a little wider than its exclusions.
 */
// The narrowest an arm gets in the portrait layout (11 px type units): its exclusions box, 48 % of it, still holds a long word of the template
// or a source name ("ClinicalTrials.gov") on one line. A column narrower than that broke words mid-way and drew a strip 2,000 px tall
// (owner's screenshot, 22 Nov 2026); below it the drawing keeps this width and the page scales it down instead.
const MIN_ARM = 236;
const PORTRAIT = { ...LAYOUT, PAD: 8, GAP_X: 12, GAP_Y: 22, SIDEBAR_W: 24, SIDEBAR_GAP: 8, PADX: 5, PADY: 6, MIN_H: 30 };
const armCount = ({ previous, other }) => (other ? 2 : 1) + (previous ? 0.5 : 0);
const portraitFixed = opts => 2 * PORTRAIT.PAD + PORTRAIT.SIDEBAR_W + PORTRAIT.SIDEBAR_GAP + PORTRAIT.GAP_X * (columnCount(opts) - 1);
function portraitLayout(ts, pageW, { previous, other }) {
  const k = ts.size.label / 11, total = pageW * unitsPerInch(ts) / k;
  const avail = total - portraitFixed({ previous, other });
  const arm = Math.max(MIN_ARM, avail / armCount({ previous, other }));
  return { ...PORTRAIT, W_MAIN: arm * 0.52, W_EXCL: arm * 0.48, W_OTHER: arm * 0.52, W_OEXCL: arm * 0.48, W_PREV: arm * 0.5 };
}
/** The narrowest drawing whose words all keep to their lines (the portrait layout at MIN_ARM), in the tokens' unit: a page narrower than it scales the flow down. */
export function prismaMinWidth(opts = {}) {
  const ts = opts.style || figureTokens(null, { medium: 'export' }), arms = { previous: !!opts.previous, other: opts.other !== false };
  return Math.ceil((portraitFixed(arms) + MIN_ARM * armCount(arms)) * ts.size.label / 11);
}
/**
 * Which layout a page box asks for: 'landscape' (the template's own) when it fits the page's width, else 'portrait'. `page` is { w, h } in
 * inches (a journal preset's figures.page, lib/display-checks.mjs journalLimits); none keeps landscape.
 */
export function prismaLayoutFor(page, opts = {}) {
  if (!page?.w) return 'landscape';
  const ts = opts.style || figureTokens(null, { medium: 'export' });
  return canvasWidth(flowGeometry(ts, LAYOUT), { previous: !!opts.previous, other: opts.other !== false }) <= page.w * unitsPerInch(ts) + 1e-6 ? 'landscape' : 'portrait';
}

export function prismaFlow(data = {}, opts = {}) {
  // `interactive` marks each box a target (data-box) for the screen; the exported figure is drawn without it.
  // `style` (figureTokens) is the medium's token set: monochrome boxes and bands (the print copy, the export set, without one);
  // a project that chose the `prisma-2020` profile gets the statement's template colours from its tokens.
  // `layout`: 'landscape' (the template's own, the default), 'portrait' (narrower boxes on `page`'s width, 6.8 in without one) or 'auto'
  // (portrait when the landscape drawing is wider than `page`, { w, h } in inches: a journal's page box)
  // `thousands`: counts of 1,000 or more with a thousands separator, as the manuscript's text prints them (AMA, Neurology)
  return flowSvg(prismaFlowScene(data, opts));
}

/**
 * The same diagram as an editable PowerPoint file (the bytes of a .pptx): one slide of the diagram's size, every box a rectangle with its
 * lines as text, every arrow a connector with an arrowhead. Takes prismaFlow's data and options, and `spell`, which rewrites each drawn
 * text (the project's spelling); the writer loads on use.
 */
export async function prismaFlowPptx(data = {}, opts = {}) {
  const { flowPptx } = await import('./flow-pptx.mjs');
  return flowPptx(prismaFlowScene(data, { ...opts, interactive: false }), { spell: opts.spell });
}

/**
 * The diagram's layout, which the SVG and the PowerPoint file are both written from, in the tokens' unit and in drawing order:
 * { ts, w, h, padY, lh, title, name, desc, bands [{ label, x, y, w, h }], titles [{ x, y, w, h, lines }],
 *   arrows [{ x1, y1, x2, y2 } or an elbow { d, points }, each with the boxes it joins: from, to, sides], boxes [{ id, aria, x, y, width, height, lines }] }.
 */
export function prismaFlowScene(data = {}, opts = {}) {
  grouped = !!opts.thousands;
  try { return layoutFlow(data, opts); } finally { grouped = false; }
}

function layoutFlow(data, opts) {
  const { previous = false, other = true, title = 'PRISMA 2020 flow diagram', interactive = false } = opts;
  const ts = opts.style || figureTokens(null, { medium: 'export' });
  const d = data;
  const layout = opts.layout === 'auto' ? prismaLayoutFor(opts.page, { style: ts, previous, other }) : opts.layout === 'portrait' ? 'portrait' : 'landscape';
  const G = flowGeometry(ts, layout === 'portrait' ? portraitLayout(ts, opts.page?.w || 6.8, { previous, other }) : LAYOUT);
  const { GAP_X, GAP_Y, PAD, W_PREV, W_MAIN, W_EXCL, W_OTHER, W_OEXCL, SIDEBAR_W, SIDEBAR_GAP } = G;
  /** A box: optional heading line, then body lines. Height derives from wrapping. */
  // in the portrait layout a line too long for its box breaks before its count, so "(n = 3478)" is never split across lines
  const keepCounts = (width, lines) => layout !== 'portrait' ? lines : lines.flatMap(l => {
    const txt = typeof l === 'object' ? l.t : l, bold = typeof l === 'object' && l.bold;
    const m = /^(.*\S) (\(n = [^)]*\))$/.exec(txt);
    return m && measure(ts, txt) > width - 2 * G.PADX ? (bold ? [{ t: m[1], bold }, { t: m[2], bold }] : [m[1], m[2]]) : [l];
  });
  const box = (width, heading, lines) => {
    const all = flowLines(ts, width, G.PADX, heading, keepCounts(width, lines));
    return { width, lines: all, height: Math.max(G.MIN_H, all.length * G.LH + 2 * G.PADY) };
  };

  // ---- boxes ------------------------------------------------------------
  const b = {};
  // Each database and register by name under its total, as the PRISMA 2020
  // statement asks ("PubMed (n = 120)"), when the counts say which.
  const named = raw => reasons(raw).map(x => `  ${x}`);
  b.identified = box(W_MAIN, 'Records identified from:', countLines([
    ['Databases', d.database_results, false, named(d.database_specific_results)],
    ['Registers', d.register_results, !has(d.register_specific_results), named(d.register_specific_results)],
  ]));
  b.removed = box(W_EXCL, 'Records removed before screening:', countLines([
    ['Duplicate records', d.duplicates, false],
    ['Records marked as ineligible by automation tools', d.excluded_automatic, true],
    ['Records removed for other reasons', d.excluded_other, true],
  ]));
  b.screened   = box(W_MAIN, null, ['Records screened', n(d.records_screened)]);
  b.excluded   = box(W_EXCL, null, ['Records excluded', n(d.records_excluded)]);
  b.sought     = box(W_MAIN, null, ['Reports sought for retrieval', n(d.dbr_sought_reports)]);
  // reports sought and not yet decided (full text not obtained, a registry entry without results) are the difference between sought and
  // assessed; a review that counts them (dbr_awaiting_reports, other_awaiting_reports) shows them under the reports not retrieved
  const awaiting = v => (has(v) ? ['Reports awaiting classification', n(v)] : []);
  b.notret     = box(W_EXCL, null, ['Reports not retrieved', n(d.dbr_notretrieved_reports), ...awaiting(d.dbr_awaiting_reports)]);
  b.assessed   = box(W_MAIN, null, ['Reports assessed for eligibility', n(d.dbr_assessed)]);
  b.excl2      = box(W_EXCL, 'Reports excluded:', reasons(d.dbr_excluded));
  // the PRISMA 2020 template for a new review says "Studies included in review"; "new studies" belongs to an updated one (previous)
  const fresh = previous ? 'new ' : '', New = previous ? 'New studies' : 'Studies';
  b.included   = box(W_MAIN, null, [`${New} included in review`, n(d.new_studies), ...(has(d.new_reports) ? [`Reports of ${fresh}included studies`, n(d.new_reports)] : [])]);

  if (other) {
    b.oIdentified = box(W_OTHER, 'Records identified from:', countLines([
      ['Websites', d.website_results, true], ['Organisations', d.organisation_results, true], ['Citation searching', d.citations_results, true],
      // the template's "etc.": any other source, each a line of its own ("Peer review, 2")
      ...sourceRows(d.other_sources_results),
    ]));
    b.oSought   = box(W_OTHER, null, ['Reports sought for retrieval', n(d.other_sought_reports)]);
    b.oNotret   = box(W_OEXCL, null, ['Reports not retrieved', n(d.other_notretrieved_reports), ...awaiting(d.other_awaiting_reports)]);
    b.oAssessed = box(W_OTHER, null, ['Reports assessed for eligibility', n(d.other_assessed)]);
    // reports were assessed and none excluded: the box says so, "(n = 0)", as the template does (10 Nov 2026: the box stood empty under its heading)
    b.oExcl     = box(W_OEXCL, 'Reports excluded:', (r => r.length || !(Number(d.other_assessed) > 0) ? r : [n(0)])(reasons(d.other_excluded)));
  }
  if (previous) {
    b.prev  = box(W_PREV, null, ['Studies included in previous version of review', n(d.previous_studies),
      ...(has(d.previous_reports) ? ['Reports of studies included in previous version of review', n(d.previous_reports)] : [])]);
    b.total = box(W_MAIN, null, ['Total studies included in review', n(d.total_studies),
      ...(has(d.total_reports) ? ['Reports of total included studies', n(d.total_reports)] : [])]);
  }

  // the analysed studies (analysedEntries): a box each, as wide as the main column or narrower when the row would not fit the canvas
  const ent = analysedEntries(d, opts), cap = s => s[0].toUpperCase() + s.slice(1);
  const an = ent.map(e => [cap(e.label), n(e.count), ...e.more.flatMap(m => [cap(m.label), n(m.count)])]);

  // ---- columns ----------------------------------------------------------
  let x = PAD + SIDEBAR_W + SIDEBAR_GAP;
  const col = {};
  if (previous) { col.prev = x; x += W_PREV + GAP_X; }
  col.main = x; x += W_MAIN + GAP_X;
  col.excl = x; x += W_EXCL + GAP_X;
  if (other) { col.other = x; x += W_OTHER + GAP_X; col.oexcl = x; x += W_OEXCL + GAP_X; }
  const canvasW = x - GAP_X + PAD;

  // ---- rows -------------------------------------------------------------
  // an arm's title wraps when its columns are narrower than it (the portrait layout); the strip grows to hold it
  const titleLines = (w, text) => (layout === 'portrait' ? wrapText(ts, text, w - 2 * G.PADX, 'head') : [text]);
  const sources = has(d.register_results) || has(d.register_specific_results) || !has(d.database_results) ? 'databases and registers' : 'databases';
  const mainTitle = titleLines(W_MAIN + GAP_X + W_EXCL, opts.mainTitle || `Identification of ${fresh}studies via ${sources}`);
  const otherTitle = other ? titleLines(W_OTHER + GAP_X + W_OEXCL, opts.otherTitle || `Identification of ${fresh}studies via other methods`) : [];
  const prevTitle = previous ? titleLines(W_PREV, 'Previous studies') : [];
  const TITLE_H = Math.max(G.TITLE_H, Math.max(mainTitle.length, otherTitle.length, prevTitle.length) * G.LH + G.PADY * 1.4);
  let y = PAD;
  const place = (bx, cx, yy) => { bx.x = cx; bx.y = yy; return bx; };
  const rowH = (...boxes) => Math.max(...boxes.filter(Boolean).map(bb => bb.height));

  const titleY = y; y += TITLE_H + GAP_Y * 0.6;
  const r1 = y; y += rowH(b.identified, b.removed, b.oIdentified) + GAP_Y;
  const r2 = y; y += rowH(b.screened, b.excluded) + GAP_Y;
  const r3 = y; y += rowH(b.sought, b.notret, b.oSought, b.oNotret) + GAP_Y;
  const r4 = y; y += rowH(b.assessed, b.excl2, b.oAssessed, b.oExcl) + GAP_Y;
  const r5 = y; y += b.included.height + GAP_Y;
  const r6 = previous ? y : null; if (previous) y += b.total.height + GAP_Y;
  const lo = PAD + SIDEBAR_W + SIDEBAR_GAP, hi = canvasW - PAD, aw = an.length ? Math.min(W_MAIN, (hi - lo - (an.length - 1) * GAP_X) / an.length) : 0;
  an.forEach((lines, i) => { b[`analysed${i + 1}`] = box(aw, null, lines); });
  const rA = an.length ? y + (an.length > 1 ? GAP_Y * 0.5 : 0) : null;
  if (an.length) y = rA + Math.max(...an.map((_, i) => b[`analysed${i + 1}`].height)) + GAP_Y;
  const canvasH = y - GAP_Y + PAD;

  place(b.identified, col.main, r1); place(b.removed, col.excl, r1);
  place(b.screened,   col.main, r2); place(b.excluded, col.excl, r2);
  place(b.sought,     col.main, r3); place(b.notret,  col.excl, r3);
  place(b.assessed,   col.main, r4); place(b.excl2,   col.excl, r4);
  place(b.included,   col.main, r5);
  if (other) {
    place(b.oIdentified, col.other, r1);
    place(b.oSought, col.other, r3); place(b.oNotret, col.oexcl, r3);
    place(b.oAssessed, col.other, r4); place(b.oExcl, col.oexcl, r4);
  }
  if (previous) { place(b.prev, col.prev, r1); place(b.total, col.main, r6); }

  // ---- the scene ---------------------------------------------------------
  for (const [id, bx] of Object.entries(b)) bx.id = id;

  // arrows: each names the boxes it joins and the sides it leaves and meets
  const arrows = [];
  const down = (from, to) => arrows.push({ x1: from.x + from.width / 2, y1: from.y + from.height, x2: to.x + to.width / 2, y2: to.y - ts.line.box, from: from.id, to: to.id, sides: ['bottom', 'top'] });
  // a side arrow meets both boxes: at the middle of the shorter one (a tall Records identified box beside a short Records removed box)
  const right = (from, to) => { const y = Math.max(from.y, to.y) + Math.min(from.height, to.height) / 2; arrows.push({ x1: from.x + from.width, y1: y, x2: to.x - ts.line.box, y2: y, from: from.id, to: to.id, sides: ['right', 'left'] }); };
  // an elbow: down from the middle of a box's foot, then across to the side of another at its middle
  const elbow = (from, to, sx, sy, ty, tx) => arrows.push({ d: `M ${sx} ${sy} V ${ty} H ${tx}`, points: [[sx, sy], [sx, ty], [tx, ty]], from: from.id, to: to.id, sides: ['bottom', tx < sx ? 'right' : 'left'] });
  down(b.identified, b.screened); down(b.screened, b.sought);
  down(b.sought, b.assessed);     down(b.assessed, b.included);
  right(b.identified, b.removed); right(b.screened, b.excluded);
  right(b.sought, b.notret);      right(b.assessed, b.excl2);
  if (other) {
    down(b.oIdentified, b.oSought); down(b.oSought, b.oAssessed);
    right(b.oSought, b.oNotret);    right(b.oAssessed, b.oExcl);
    // elbow from the other-methods column back into the included box
    const sx = b.oAssessed.x + b.oAssessed.width / 2, sy = b.oAssessed.y + b.oAssessed.height;
    const ty = b.included.y + b.included.height / 2, tx = b.included.x + b.included.width;
    elbow(b.oAssessed, b.included, sx, sy, ty, tx + 1);
  }
  if (previous) {
    down(b.included, b.total);
    const sx = b.prev.x + b.prev.width / 2, sy = b.prev.y + b.prev.height;
    const ty = b.total.y + b.total.height / 2, tx = b.total.x;
    elbow(b.prev, b.total, sx, sy, ty, tx - 1);
  }
  const anBoxes = an.map((_, i) => b[`analysed${i + 1}`]);
  if (an.length) arrows.push(...analysedRow(previous ? b.total : b.included, anBoxes, { lo, hi, gapX: GAP_X, top: rA, end: ts.line.box, lw: ts.line.arrow }));

  // phase bands
  const bands = [], band = (label, top, bottom) => bands.push({ label, x: PAD, y: top, w: SIDEBAR_W, h: bottom - top });
  const bandIdEnd = r1 + rowH(b.identified, b.removed, b.oIdentified);
  const bandScEnd = r4 + rowH(b.assessed, b.excl2, b.oAssessed, b.oExcl);
  band('Identification', titleY, bandIdEnd);
  band('Screening', r2 - GAP_Y * 0.5, bandScEnd);
  band('Included', r5 - GAP_Y * 0.5, an.length ? rA + anBoxes[0].height : (r6 ?? r5) + (previous ? b.total.height : b.included.height));

  // title bars
  // registers named only when the review searched one (the template asks to delete what does not apply)
  const titles = [], titleBar = (x0, w, lines) => titles.push({ x: x0, y: titleY, w, h: TITLE_H, lines });
  if (previous) titleBar(col.prev, W_PREV, prevTitle);
  titleBar(col.main, W_MAIN + GAP_X + W_EXCL, mainTitle);
  if (other) titleBar(col.other, W_OTHER + GAP_X + W_OEXCL, otherTitle);

  // boxes, in the order they are drawn, each with the name a reader of the page hears
  const boxes = [], add = (bx, aria) => { if (bx) boxes.push(Object.assign(bx, { aria })); };
  add(b.prev, 'Previous studies');
  add(b.identified, 'Records identified'); add(b.removed, 'Records removed before screening');
  add(b.screened, 'Records screened'); add(b.excluded, 'Records excluded');
  add(b.sought, 'Reports sought for retrieval'); add(b.notret, 'Reports not retrieved');
  add(b.assessed, 'Reports assessed for eligibility'); add(b.excl2, 'Reports excluded');
  add(b.oIdentified, 'Records identified via other methods');
  add(b.oSought, 'Reports sought for retrieval, other methods'); add(b.oNotret, 'Reports not retrieved, other methods');
  add(b.oAssessed, 'Reports assessed for eligibility, other methods'); add(b.oExcl, 'Reports excluded, other methods');
  add(b.included, 'Studies included in review');
  add(b.total, 'Total studies included in review');
  anBoxes.forEach((bx, i) => add(bx, ent[i].label));

  // `name`: what the diagram is, for a file that needs a title when the figure carries none (a journal sets the caption)
  return { ts, w: canvasW, h: canvasH, padY: G.PADY, lh: G.LH, title, name: 'PRISMA 2020 flow diagram', interactive, bands, titles, arrows, boxes,
    desc: `PRISMA 2020${other ? '' : ', databases and registers only'}${layout === 'portrait' ? ', portrait' : ''}` };
}

/** A line of the analysed studies' branching (analysedRow) that ends in no head: the trunk under the included box and the bar across. */
const flowLine = (t, a) => `<line class="c-arrow" x1="${Math.round(a.x1 * 10) / 10}" y1="${Math.round(a.y1 * 10) / 10}" x2="${Math.round(a.x2 * 10) / 10}" y2="${Math.round(a.y2 * 10) / 10}" stroke="${t.color.ink}" stroke-width="${t.line.arrow}"/>`;

/**
 * The boxes under the last included box that say which of the included studies the analyses hold (owner, 25 Nov 2026: "studies in the
 * primary meta-analysis of the sham SMCR 60 (130 outcomes)", "randomised-withdrawal studies analysed separately 12", "included studies
 * without a usable sham SMCR 44"), from opts.analysed or, without it, data.analysed: a list of { label, count, more } (more: the box's
 * further lines, each { label, count }, as "130 outcomes"), or the text "Label, 60; Label, 12". The labels and counts are the review's own;
 * nothing is summed or checked against the included box. Each entry is a box of its own, in one row under the included box (under the
 * total box of an updated review), joined to it by a line that branches to each. None (the default): the diagram as before.
 */
export function analysedEntries(data = {}, opts = {}) {
  const raw = opts.analysed ?? data.analysed;
  const num = v => (v != null && /^\d+$/.test(String(v).trim()) ? Number(v) : null);
  const named = e => e && typeof e === 'object' && String(e.label ?? '').trim();
  const list = typeof raw === 'string' ? raw.split(';').filter(p => p.trim()).map(p => { const i = p.lastIndexOf(','); return i < 0 ? { label: p } : { label: p.slice(0, i), count: p.slice(i + 1) }; })
    : Array.isArray(raw) ? raw : [];
  return list.filter(named).map(e => ({ label: String(e.label).trim(), count: num(e.count), more: (Array.isArray(e.more) ? e.more : []).filter(named).map(m => ({ label: String(m.label).trim(), count: num(m.count) })) }));
}

/**
 * Places the analysed boxes (all of one width) in a row at `top` under `last`, centred under it and kept within lo to hi, each as high as the
 * highest, and answers the lines that join them: one arrow when a lone box stands under the middle of `last`, else a trunk down from `last`
 * to a bar across the boxes' middles and an arrow down from the bar into each. The trunk and the bar have no head (`head: false`); `end` is
 * how far short of a box's top an arrow stops, `lw` the line's weight (the bar runs half of it past each end, so its corners close).
 */
export function analysedRow(last, boxes, { lo, hi, gapX, top, end = 0, lw = 0 }) {
  const n = boxes.length;
  if (!n) return [];
  const width = boxes[0].width, rowW = n * width + (n - 1) * gapX, cx = last.x + last.width / 2, height = Math.max(...boxes.map(bx => bx.height));
  let x = Math.max(lo, Math.min(hi - rowW, cx - rowW / 2));
  for (const bx of boxes) { Object.assign(bx, { x, y: top, height }); x += width + gapX; }
  const y0 = last.y + last.height, mids = boxes.map(bx => bx.x + bx.width / 2);
  if (n === 1 && Math.abs(mids[0] - cx) < 0.5) return [{ x1: cx, y1: y0, x2: cx, y2: top - end, from: last.id, to: boxes[0].id, sides: ['bottom', 'top'] }];
  const bar = (y0 + top) / 2, a = Math.min(cx, ...mids) - lw / 2, z = Math.max(cx, ...mids) + lw / 2;
  return [{ x1: cx, y1: y0, x2: cx, y2: bar, from: last.id, to: null, sides: ['bottom', null], head: false },
    { x1: a, y1: bar, x2: z, y2: bar, from: null, to: null, head: false },
    ...boxes.map((bx, i) => ({ x1: mids[i], y1: bar, x2: mids[i], y2: top - end, from: null, to: bx.id, sides: [null, 'top'] }))];
}

/** The scene as SVG in the house flow style (lib/flow-draw.mjs): the bands, the title strips, the arrows, then the boxes over them. */
function flowSvg(sc) {
  const { ts } = sc, AH = 'ah-prisma';
  const body = bx => flowBox(ts, bx, { padY: sc.padY, lh: sc.lh });
  const out = [
    ...sc.bands.map(x => flowBand(ts, x.x, x.y, x.w, x.h, x.label)),
    // one line keeps flowTitle's drawing
    ...sc.titles.map(x => flowTitle(ts, x.x, x.y, x.w, x.h, x.lines.length === 1 ? x.lines[0] : x.lines)),
    ...sc.arrows.map(a => (a.head === false ? flowLine(ts, a) : a.d ? flowPath(ts, AH, a.d) : flowArrow(ts, AH, a.x1, a.y1, a.x2, a.y2))),
    ...sc.boxes.map(bx => (sc.interactive
      ? `<g role="button" tabindex="0" data-box="${bx.id}" aria-label="${esc(bx.aria)}">${body(bx)}</g>`
      : `<g role="group" aria-label="${esc(bx.aria)}">${body(bx)}</g>`))];
  return svgRoot(ts, sc.w, sc.h, out.join(''), { title: sc.title, desc: sc.desc, defs: flowMarker(ts, AH) });
}

/** The house drawings app/lint-figures.mjs checks: the diagram with both other arms and named sources. */
export const __fixture = style => [{ name: 'prismaFlow', svg: prismaFlow({ database_results: 1240, register_results: 18, database_specific_results: 'PubMed, 800; Embase, 440', duplicates: 312,
  records_screened: 942, records_excluded: 801, dbr_sought_reports: 141, dbr_notretrieved_reports: 6, dbr_assessed: 135, dbr_excluded: 'Wrong population, 31; Wrong design, 22', new_studies: 65, new_reports: 71 },
  { style, previous: true, other: true }) }];
