// The key results deck (docs/Key_Results.md): lib/key-results.mjs's confident findings as a short presentation, made each time it is
// opened from the analyses as they are now. A title slide; for a time-to-event analysis, a slide of the overall test with its
// Kaplan–Meier curves, a table of every pair, and a slide per confident pair with the two groups' curves; for pooled analyses, tables of
// the confident effects and of the estimates. Every number and curve is the one the analysis saved: the curves are the house drawing
// (lib/survival-fig.mjs) with the options the Analysis page gives it, sized for a slide; nothing is typed in.
//
// Each slide is a scene of positioned texts, figures and tables, written from that one scene as an SVG (shown in the app, presented,
// saved as pictures) and as a PowerPoint slide (text boxes, real tables, and each figure as a picture: vector SVG with a PNG beside it
// for viewers that cannot draw SVG), so the three never disagree. A slide is a picture for a room, like a figure: one sans typeface
// (Helvetica's widths, lib/textwidth.mjs), ink and one grey for text and rules; the curves' groups in colour (groupLooks; the owner's
// choice, 5 Dec 2026, for slides only: the manuscript's figures stay ink and grey). 16:9, 1280 × 720.
import { wrap, textWidth } from './textwidth.mjs';
import { lib_text$escXml as xml } from "../boot.mjs";
import { effectText, testText, runDay, pText, fmtNum } from './key-results.mjs';
import { kmFigureParts, survivalFigureOptions } from './survival-fig.mjs';
import { figureTokens, tokensAt } from './figure-style.mjs';
import { seriesStyle } from './plot-draw.mjs';
import { pptxParts, pptxBytes, HEAD, NS, TREE, hex, esc as xesc } from './flow-pptx.mjs';

export const SLIDE = { w: 1280, h: 720, pad: 64 };
const INK = '#111111', GREY = '#5f6368', RULE = '#111111', HAIR = '#d9d9d9', PAGE = '#ffffff', FONT = 'Helvetica, Arial, sans-serif';
const LEAD = 1.3, TOP = 56, FOOT = 13, COL_GAP = 44, FIG_W = 700, SWATCH = 24, SWATCH_GAP = 8;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "8 Oct 2026" from an ISO date. */
export const longDay = at => { const d = runDay(at); if (!/^\d{4}-\d\d-\d\d$/.test(d)) return ''; const [y, m, dd] = d.split('-').map(Number); return `${dd} ${MONTHS[m - 1]} ${y}`; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cap = t => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const pBare = p => pText(p).replace(/^p /, '');
// a ratio and its interval with two decimals each, as effectText writes them, so the ends read alike
const two = v => (Math.abs(v) >= 100 ? String(Number(Number(v).toPrecision(3))) : Number(v).toFixed(2));
const hrText = e => `${two(e.est)} (${two(e.lo)} to ${two(e.hi)})`;

/** Why the held findings are held, counted by reason: "3 results: the data changed after this analysis ran". */
export function heldSummary(held) {
  const by = new Map();
  for (const f of held) for (const r of f.reasons.slice(0, 1)) by.set(r, (by.get(r) || 0) + 1);
  return [...by].map(([r, n]) => `${plural(n, 'result')}: ${r.charAt(0).toLowerCase()}${r.slice(1)}`);
}

// ---- layout ------------------------------------------------------------------------------------------------------------------------

/** A slide under construction: put() places a text and returns the y under it. */
function slide(name) {
  const sc = { w: SLIDE.w, h: SLIDE.h, title: name, texts: [], figures: [], tables: [] };
  sc.put = (x, y, size, weight, color, lines, role, { w = SLIDE.w - SLIDE.pad - x, anchor = 'start' } = {}) => {
    sc.texts.push({ x, y: y + size, size, weight, color, lines, role, w, anchor });
    return y + lines.length * size * LEAD;
  };
  return sc;
}
/** The largest of `sizes` at which `text` takes at most `max` lines of `width`, and its lines; at the smallest size every line, so no word is lost. */
function fit(text, width, sizes, max = 1) {
  for (const size of sizes) { const lines = wrap(text, width, size); if (lines.length <= max) return { size, lines }; }
  const size = sizes.at(-1); return { size, lines: wrap(text, width, size) };
}
/** The title of a content slide, one line where it can be, two at most; returns the top of the content under it. */
function heading(sc, text) {
  const { size, lines } = fit(text, SLIDE.w - 2 * SLIDE.pad, [34, 30, 26, 22], 2);
  return sc.put(SLIDE.pad, TOP, size, 600, INK, lines, 'title') + 36;
}
/** The foot of a content slide: its source on the left, the slide's number on the right; returns the bottom of the content above it. */
function foot(sc, text, no, of) {
  const num = `${no} / ${of}`, numW = textWidth(num, FOOT) + 24;
  const lines = wrap(text, SLIDE.w - 2 * SLIDE.pad - numW, FOOT), y = SLIDE.h - 40 - lines.length * FOOT * LEAD;
  if (text) sc.put(SLIDE.pad, y, FOOT, 400, GREY, lines, 'foot');
  sc.put(SLIDE.w - SLIDE.pad, SLIDE.h - 40 - FOOT * LEAD, FOOT, 400, GREY, [num], 'number', { w: numW, anchor: 'end' });
  return y - 28;
}

/**
 * A table: `cols` [{ head, w, align }], `rows` [{ cells, weight }]. Cells wrap within their column; the head is grey over a rule and a
 * rule closes the table. Returns the y under it. The scene keeps the table whole (for PowerPoint's own table) with each row's height.
 */
function measure(cols, rows, { size = 18, headSize = 15 } = {}) {
  const padY = 9, gap = 16;
  const cellLines = (t, c, z) => wrap(String(t ?? ''), c.w - (c === cols.at(-1) ? 0 : gap) - (c.swatch ? SWATCH + SWATCH_GAP : 0), z);
  const head = cols.map(c => cellLines(c.head, c.swatch ? { ...c, swatch: false } : c, headSize));
  const headH = Math.max(...head.map(l => l.length)) * headSize * LEAD + padY;
  const laid = rows.map(r => { const lines = r.cells.map((t, i) => cellLines(t, cols[i], size)); return { ...r, lines, h: Math.max(...lines.map(l => l.length)) * size * LEAD + 2 * padY }; });
  return { cols, head, headH, rows: laid, size, headSize, padY, gap, w: cols.reduce((t, c) => t + c.w, 0) };
}
function table(sc, x, y, cols, rows, opts) {
  const t = { ...measure(cols, rows, opts), x, y };
  sc.tables.push(t);
  return y + t.headH + t.rows.reduce((s, r) => s + r.h, 0);
}
/** A table's rows in runs that each fit `room` under the head, by their measured heights: [[row]]. */
function pages(cols, rows, room, opts) {
  const m = measure(cols, rows, opts), out = [[]];
  let used = m.headH;
  m.rows.forEach((r, i) => { if (out.at(-1).length && used + r.h > room) { out.push([]); used = m.headH; } out.at(-1).push(rows[i]); used += r.h; });
  // as many slides as that takes, the rows shared evenly among them where the shares fit, so no slide holds a lone last row
  const k = out.length, per = Math.ceil(rows.length / k), even = Array.from({ length: k }, (_, i) => rows.slice(i * per, (i + 1) * per)).filter(x => x.length);
  const fits = even.length === k && even.every((part, i) => m.headH + m.rows.slice(i * per, i * per + part.length).reduce((t, r) => t + r.h, 0) <= room);
  return fits ? even : out;
}
/** Where the content of a slide with this title and foot starts and ends. */
function frame(title, footText) { const sc = slide(title); return { top: heading(sc, title), bottom: foot(sc, footText, 99, 99) }; }
/** A figure (an SVG with a viewBox) scaled to fit a box, top left; returns its drawn size. */
function figure(sc, svg, x, y, w, h, alt) { sc.figures.push({ x, y, w, h, svg, alt }); return { w, h }; }

/**
 * The house figure tokens at a slide's scale: the screen drawing's, its words at 16 px (15 for the small ones) and its lines a third
 * heavier, so a figure drawn at its box's width in slide pixels reads from the back of a room without being scaled.
 */
export function slideTokens() {
  const t = figureTokens(null, { medium: 'screen' });
  return tokensAt(t, { size: { label: 16, small: 15 }, line: { ci: 1.6, axis: 1.2, hair: 1 }, dot: t.dot * 1.3, pad: 0 });
}

/**
 * The house Kaplan–Meier drawing filling its box: drawn at the box's width in slide pixels, its plot as tall as the box leaves once the
 * axis, its words and the numbers at risk are placed. Returns { svg, w, h } in slide pixels.
 */
function kmFit(km, opts, box) {
  const draw = r => kmFigureParts(km, { ...opts, width: box.w, plotRatio: r });
  const r0 = 0.4, p0 = draw(r0), over = p0.height - box.w * r0;
  const r = Math.min(0.62, Math.max(0.22, (box.h - over) / box.w)), p = draw(r), s = Math.min(1, box.w / p.width, box.h / p.height);
  return { svg: p.svg, w: p.width * s, h: p.height * s };
}

// One colour per group on the slides only (the owner, 5 Dec 2026: "Colour on slides only"; the manuscript's figures stay ink and grey):
// the Okabe–Ito colours, which stay apart for the common colour-vision deficiencies, a group's own across every slide, its line style
// kept as a second cue. The group the person marks to stand out (the survival view's `emphasis`) takes vermillion and a heavier line;
// the rest take the others in the order of the groups.
const HUES = ['#0072B2', '#009E73', '#CC79A7', '#E69F00', '#56B4E9', '#000000'], STAND_OUT = '#D55E00';
/** A group's line on every slide: { name → { cls, stroke, width, dash } }, from its place among all the analysis's groups. */
export function groupLooks(t, names, { colour = true, emphasis = '' } = {}) {
  const out = new Map(), others = names.filter(n => n !== emphasis);
  names.forEach((n, i) => {
    const st = seriesStyle(t, i);
    if (!colour) { out.set(n, st); return; }
    const own = n === emphasis, heavy = t.line.ci * 1.8;
    out.set(n, { cls: 'c-hue', stroke: own ? STAND_OUT : HUES[others.indexOf(n) % HUES.length], width: own ? heavy * 1.35 : heavy, dash: st.dash });
  });
  return out;
}

// ---- slides ------------------------------------------------------------------------------------------------------------------------

/** A statistic as the right column prints it: its label in grey over its value. */
function stat(sc, x, y, w, label, value, { size = 28, note = '' } = {}) {
  // a label given as lines keeps its breaks (the measure, then what it compares), each wrapped within the column
  y = sc.put(x, y, 15, 400, GREY, [label].flat().flatMap(l => wrap(l, w, 15)), 'label', { w }) + 2;
  y = sc.put(x, y, size, 600, INK, fit(value, w, [size, size - 4, size - 8], 1).lines, 'value', { w });
  if (note) y = sc.put(x, y + 2, 16, 400, INK, wrap(note, w, 16), 'note', { w });
  return y + 22;
}

/** The groups' counts, as the slide's right column shows them. */
const countsTable = (sc, x, y, w, sv, names, looks) => {
  // a number column as wide as its head and its widest number need, with room for a viewer's own cell margins (PowerPoint's 0.1 inch a side)
  const shown = sv.groups.filter(g => names.includes(g.name));
  const numW = Math.max(96, ...['Patients', cap(sv.event)].map(t => Math.min(160, textWidth(t, 15) + 28)), ...shown.flatMap(g => [g.n, g.events]).map(v => textWidth(fmtNum(v, 0), 17) + 28));
  const nameW = w - 2 * numW;
  // each group's line before its name, as in the numbers at risk: the table is the curves' key too
  return table(sc, x, y, [{ head: cap(sv.by), w: nameW, swatch: !!looks }, { head: 'Patients', w: numW, align: 'end' }, { head: cap(sv.event), w: numW, align: 'end' }],
    shown.map(g => ({ cells: [g.name, fmtNum(g.n, 0), fmtNum(g.events, 0)], look: looks?.of.get(g.name) })), { size: 17 });
};

// the curve's axis named by what it counts: "Progression-free probability"; death keeps "Survival probability"
const freeOf = event => (/^(death|died|mortality|dead)$/i.test(event || '') ? 'Survival probability' : `${cap(String(event || 'Event').toLowerCase())}-free probability`);

function survivalSlides(model, sv, run, looks) {
  // the options the Analysis page draws with (its months ticks when the person set none); the test's p stands beside the curves rather
  // than in them, and the rows of the numbers at risk name the groups, each with its line, in place of names at the curves' ends
  const given = survivalFigureOptions(sv.tests, sv.spec);
  const out = [], opts = { xLabel: sv.xLabel || 'Months', yLabel: freeOf(sv.event), ci: false, ...given, p: undefined, pText: '', style: looks.t, endLabels: false, nameShare: 0.22, seriesOf: n => looks.of.get(n) };
  const figW = FIG_W, right = SLIDE.pad + figW + COL_GAP;
  const where = `${plural(sv.n, 'patient')}, ${plural(sv.events, 'event')}`;
  const adjusted = `Holm–Šidák adjusted over the ${sv.pairs.length} pairs`;
  // one finding with its curves: the overall test, or a pair
  const curveSlide = (f, names, side) => () => (no, of) => {
    const sc = slide(f.statement);
    const top = heading(sc, f.statement), bottom = foot(sc, side.foot, no, of);
    // the curves at the largest size the box allows; the column of numbers starts beside them, so no gap opens between the two
    // the groups' counts above the statistics, where both fit; else the statistics alone, and the numbers at risk name every group. Where
    // the counts table stands it is the key (each group's line and name), so the rows at risk keep their lines and the plot takes the names' room
    const x = right, w = SLIDE.w - SLIDE.pad - x;
    const probe = slide(''), statsH = side.stats.reduce((yy, s) => stat(probe, x, yy, w, s.label, s.value, s), 0);
    const counts = slide(''), countsH = countsTable(counts, x, 0, w, sv, names, looks) + 32, keyed = top + countsH + statsH <= bottom;
    if (sv.km) {
      const g = kmFit(sv.km, { ...opts, groups: names, pairs: undefined, source: undefined, riskNames: !keyed }, { w: figW, h: bottom - top });
      figure(sc, g.svg, SLIDE.pad, top, g.w, g.h, `Kaplan–Meier curves: ${names.join(', ')}`);
    }
    let y = keyed ? countsTable(sc, x, top, w, sv, names, looks) + 32 : top;
    for (const s of side.stats) y = stat(sc, x, y, w, s.label, s.value, s);
    return sc;
  };
  const overall = model.confident.find(f => f.id === 'survival.overall');
  if (overall) {
    out.push(curveSlide(overall, sv.groups.map(g => g.name), { foot: `Kaplan–Meier curves with the numbers at risk; ${where}. Analysis of ${run}.`,
      stats: [{ label: overall.test, value: pText(overall.p) }] }));

  }
  // every pair, the ones that differ in bold: the reader sees what did not differ beside what did
  if (sv.pairs.length > 1) {
    const n = sv.pairs.filter(x => x.confident).length, anyHr = sv.pairs.some(x => x.effect);
    const head = `${n} of ${sv.pairs.length} ${sv.by.toLowerCase()} pairs differ in ${sv.event.toLowerCase()} after adjustment`;
    const tally = g => { const x = sv.groups.find(y => y.name === g); return x ? `${fmtNum(x.events, 0)} of ${fmtNum(x.n, 0)}` : ''; };
    const cols = [{ head: 'Comparison', w: anyHr ? 400 : 560 }, { head: `${cap(sv.event)}, events of patients`, w: 250 },
      ...(anyHr ? [{ head: 'Hazard ratio (95% CI)', w: 230 }] : []), { head: 'p', w: 130, align: 'end' }, { head: 'Adjusted p', w: 142, align: 'end' }];
    const rows = sv.pairs.map(x => ({ weight: x.confident ? 600 : 400,
      cells: [`${x.a} vs ${x.b}`, `${tally(x.a)} vs ${tally(x.b)}`, ...(anyHr ? [x.effect ? hrText(x.effect) : '–'] : []), pBare(x.p), x.pAdj != null ? pBare(x.pAdj) : '–'] }));
    const note = anyHr ? `Hazard ratios from a Cox model, each group against ${sv.reference}.${sv.caveats.length ? ` ${cap(sv.caveats.join('; '))}.` : ''}` : '';
    const noteH = note ? 20 + wrap(note, SLIDE.w - 2 * SLIDE.pad, 17).length * 17 * LEAD : 0;
    const footText = `Log-rank tests, ${adjusted}. Bold: different after adjustment. ${where}. Analysis of ${run}.`;
    const titled = (i, k) => (k > 1 ? `${head} (${i + 1} of ${k})` : head);
    const f0 = frame(titled(0, 2), footText), runs = pages(cols, rows, f0.bottom - f0.top - noteH);
    runs.forEach((part, i) => out.push(() => (no, of) => {
      const title = titled(i, runs.length), sc = slide(title), top = heading(sc, title);
      let y = table(sc, SLIDE.pad, top, cols, part);
      if (note) y = sc.put(SLIDE.pad, y + 20, 17, 400, INK, wrap(note, SLIDE.w - 2 * SLIDE.pad, 17), 'note');
      foot(sc, footText, no, of);
      return sc;
    }));
  }
  for (const f of model.confident.filter(x => x.source === 'survival' && x.id !== 'survival.overall')) {
    const pair = sv.pairs.find(x => x.id === f.id), e = pair?.effect;
    const stats = [f.pAdj != null ? { label: `Log-rank test, ${adjusted}`, value: `p ${pBare(f.pAdj)}`, note: `Unadjusted ${pText(f.p)}` } : { label: 'Log-rank test', value: pText(f.p) }];
    if (e) stats.push({ label: ['Hazard ratio (95% CI)', e.of], value: hrText(e), size: 24,
      note: cap(e.caveats.join('; ')) });
    out.push(curveSlide(f, f.figure.groups, { foot: `Kaplan–Meier curves with the numbers at risk. Analysis of ${run}.`, stats }));
  }
  return out;
}

// a cohort curve's axis by the kind of event its name says: death, progression or recurrence; any other, event-free
// (progression or death is progression-free survival, so progression is read first)
const probOf = event => (/progress/i.test(event) ? 'Progression-free probability' : /recur/i.test(event) ? 'Recurrence-free probability'
  : /\b(death|died|dead|mortality)\b/i.test(event) ? 'Survival probability' : 'Event-free probability');
const pct0 = v => fmtNum(Math.round(Number(v)), 0);
const num1 = v => fmtNum(v, Number.isInteger(Number(v)) ? 0 : 1);

/**
 * A slide per Kaplan–Meier analysis kept on a cohort of the patients (model.cohorts): its curve, and beside it the counts, the median, the
 * survival at the times the analysis asked for and the median follow-up, each as the analysis's result rows hold it. A group keeps the
 * colour it has on the other slides (a cohort filtered to one strategy is drawn in that strategy's colour).
 */
function cohortSlides(model, run, looks) {
  return model.cohorts.map(c => () => (no, of) => {
    const months = /month/i.test(c.xLabel), unit = months ? ' months' : '';
    const one = c.groups.length === 1, label = c.where.join(', ');
    const title = `${c.event}${label ? `, ${label}` : ''}: ${fmtNum(c.events ?? 0, 0)} of ${plural(c.n ?? 0, 'patient')}`;
    const sc = slide(title), top = heading(sc, title);
    const day = longDay(c.at) || run;
    const bottom = foot(sc, `Kaplan–Meier estimate${c.p != null ? ' and log-rank test' : ''}${c.name ? ` (${c.name})` : ''}; ${plural(c.n ?? 0, 'patient')}, ${plural(c.events ?? 0, 'event')}. Analysis of ${day}.`, no, of);
    // a group of the strategy analysis keeps its colour; any other is ink, with the house line styles (no colour that belongs to another group)
    const names = c.groups.map(g => g.name), own = groupLooks(looks.t, names, { colour: false });
    const lookOf = n => looks.of.get(n) || own.get(n) || own.get(names[0]);
    const opts = { xLabel: c.xLabel, yLabel: probOf(c.event), ci: false, style: looks.t, endLabels: false, nameShare: 0.22, seriesOf: n => lookOf(n), pText: '' };
    // one group is named by the cohort it is (the strategy it was filtered to), not "All"
    const km = one && label ? { by: c.km.by.map(x => ({ ...x, group: label })) } : c.km;
    const g = kmFit(km, opts, { w: FIG_W, h: bottom - top });
    figure(sc, g.svg, SLIDE.pad, top, g.w, g.h, `Kaplan–Meier curve: ${c.event}${label ? `, ${label}` : ''}`);
    const x = Math.round(SLIDE.pad + g.w + COL_GAP), w = SLIDE.w - SLIDE.pad - x;
    const ci = (lo, hi) => (lo != null && hi != null ? ` (${num1(lo)} to ${num1(hi)})` : '');
    const stats = [];
    if (c.p != null) stats.push({ label: `Log-rank test${c.df ? `, ${c.df} df` : ''}`, value: pText(c.p) });
    for (const gr of c.groups) {
      const head = one ? '' : `${gr.name}: `;
      if (!one) stats.push({ label: gr.name, value: `${fmtNum(gr.events ?? 0, 0)} of ${fmtNum(gr.n ?? 0, 0)}`, size: 22 });
      if (one) stats.push({ label: 'Patients with the event', value: `${fmtNum(gr.events ?? 0, 0)} of ${fmtNum(gr.n ?? 0, 0)}` });
      if (gr.median) stats.push({ label: `${head}Median time to the event (95% CI)`, value: gr.median.est == null ? 'Not reached' : `${num1(gr.median.est)}${unit}${ci(gr.median.lo, gr.median.hi)}`, size: 24 });
      for (const a of gr.at.slice(0, 3)) stats.push({ label: `${head}${probOf(c.event).replace(/ probability$/, '')} at ${num1(a.time)}${unit} (95% CI)`, value: `${pct0(a.est)}%${a.lo != null && a.hi != null ? ` (${pct0(a.lo)} to ${pct0(a.hi)})` : ''}`, size: 24 });
      if (gr.followUp) stats.push({ label: `${head}Median follow-up, reverse Kaplan–Meier (quartiles)`, value: `${num1(gr.followUp.est)}${unit}${gr.followUp.q1 != null ? ` (${num1(gr.followUp.q1)} to ${num1(gr.followUp.q3)})` : ''}`, size: 24 });
    }
    // as many statistics as the column holds, in this order; the curve carries the rest
    let y = top;
    for (const st of stats) { const probe = slide(''); if (stat(probe, x, y, w, st.label, st.value, st) > bottom) break; y = stat(sc, x, y, w, st.label, st.value, st); }
    return sc;
  });
}

/** Rows of a pooled table, as many to a slide as fit by their measured heights. */
function pooledSlides(rows, head, cols, footText) {
  const titled = (i, k) => (k > 1 ? `${head} (${i + 1} of ${k})` : head);
  const f0 = frame(titled(0, 2), footText), runs = pages(cols, rows, f0.bottom - f0.top);
  return runs.map((part, i) => () => (no, of) => { const title = titled(i, runs.length), sc = slide(title), top = heading(sc, title); table(sc, SLIDE.pad, top, cols, part); foot(sc, footText, no, of); return sc; });
}

/**
 * The deck: { title, slides: [scene] }. A scene is { w, h, title, texts: [{ x, y, size, weight, color, lines, role, w, anchor }],
 * figures: [{ x, y, w, h, svg, alt }], tables: [...] } where a text's `y` is its first baseline. `name` is the project's name, `today`
 * the date the deck is drawn (ISO), so it says when it was made.
 */
export function keyResultsDeck(model, { name = '', today = '', colour = true } = {}) {
  const run = longDay(model.at) || longDay(today), sv = model.survival;
  const makers = [], t = slideTokens(), names = sv ? sv.groups.map(g => g.name) : [], emphasis = String(sv?.spec?.view?.emphasis || '');
  const looks = { t, colour, of: groupLooks(t, names, { colour, emphasis: names.includes(emphasis) ? emphasis : '' }) };
  if (sv && model.confident.some(f => f.source === 'survival')) makers.push(...survivalSlides(model, sv, run, looks));
  if (model.cohorts?.length) makers.push(...cohortSlides(model, run, looks));
  const pooled = model.confident.filter(f => f.source === 'pooled');
  if (pooled.length) {
    makers.push(...pooledSlides(pooled.map(f => ({ cells: [f.title, f.k != null ? fmtNum(f.k, 0) : '–', effectText({ ...f.effect, of: '' }), f.p != null ? pBare(f.p) : 'CI excludes the null'] })),
      'Pooled effects', [{ head: 'Outcome', w: 470 }, { head: 'Studies', w: 120, align: 'end' }, { head: 'Effect (95% CI)', w: 382 }, { head: 'p', w: 180, align: 'end' }],
      `Meta-analyses on the data as they are now, significant after Holm over each outcome's tests. Analyses of ${run}.`));
  }
  if (model.estimates.length) {
    const head = model.estimates.every(f => f.effect?.percent) ? 'Pooled proportions' : 'Pooled estimates';
    makers.push(...pooledSlides(model.estimates.map(f => ({ cells: [f.title, f.k != null ? fmtNum(f.k, 0) : '–', effectText(f.effect), f.certainty ? cap(String(f.certainty).toLowerCase()) : '–'] })),
      head, [{ head: 'Outcome', w: 470 }, { head: 'Studies', w: 120, align: 'end' }, { head: 'Estimate (95% CI)', w: 362 }, { head: 'Certainty', w: 200 }],
      `Random-effects estimates of single groups; none is a test. Analyses of ${run}.`));
  }
  const of = makers.length + 1;
  const slides = [titleSlide(model, { name, today, of, empty: !makers.length }), ...makers.map((m, i) => m()(i + 2, of))];
  return { title: name ? `Key results, ${name}` : 'Key results', slides };
}

/** The first slide: the project, the date, and how many results stand (or, when none does, what waits and why, without its numbers). */
function titleSlide(model, { name, today, of, empty }) {
  const sc = slide('Key results'), w = SLIDE.w - 2 * SLIDE.pad;
  let y = 220;
  if (name) { const t = fit(name, w, [48, 42, 36], 2); y = sc.put(SLIDE.pad, y, t.size, 600, INK, t.lines, 'title'); }
  y = sc.put(SLIDE.pad, y + 12, 28, 400, INK, ['Key results'], name ? 'subtitle' : 'title');
  y += 36;
  if (!empty) {
    const k = model.cohorts?.length || 0, curves = k ? plural(k, 'cohort curve') : '';
    const line = model.tests ? `${model.confident.length} of ${plural(model.tests, 'test')} significant after adjustment${k ? `, and ${curves}` : ''}, on the data as they are now`
      : `${[model.estimates.length ? plural(model.estimates.length, 'pooled estimate') : '', curves].filter(Boolean).join(' and ')} on the data as they are now`;
    sc.put(SLIDE.pad, y, 20, 400, GREY, wrap(line, w, 20), 'summary');
  } else {
    const head = model.held.length ? 'No result is confident yet' : model.tests ? 'No significant result' : 'No analysis result to show';
    y = sc.put(SLIDE.pad, y, 24, 600, INK, [head], 'head') + 8;
    for (const l of heldSummary(model.held)) y = sc.put(SLIDE.pad, y, 20, 400, INK, wrap(`${cap(l)}.`, w, 20), 'held') + 4;
    const runs = [...new Set(model.held.map(f => longDay(f.at)).filter(Boolean))];
    if (runs.length) sc.put(SLIDE.pad, y + 4, 17, 400, GREY, [`Analysis run on ${runs.join(', ')}`], 'held');
  }
  foot(sc, `Made by Lykos${today ? ` on ${longDay(today)}` : ''} from the project's analyses.`, 1, of);
  return sc;
}

// ---- writers -----------------------------------------------------------------------------------------------------------------------

/** One slide as a standalone SVG. */
export function keyResultsSvg(sc) {
  const text = t => t.lines.map((l, i) => `<text x="${t.x}" y="${(t.y + i * t.size * LEAD).toFixed(1)}" font-size="${t.size}" font-weight="${t.weight}" fill="${t.color}"${t.anchor === 'end' ? ' text-anchor="end"' : ''}>${xml(l)}</text>`).join('');
  const inner = svg => String(svg).replace(/^<\?xml[^>]*>\s*/, '');
  const fig = f => inner(f.svg).replace(/^<svg\b([^>]*)>/, (m, a) => `<svg${a.replace(/\s(?:width|height|x|y|preserveAspectRatio)="[^"]*"/g, '')} x="${f.x.toFixed(1)}" y="${f.y.toFixed(1)}" width="${f.w.toFixed(1)}" height="${f.h.toFixed(1)}" preserveAspectRatio="xMinYMin meet">`);
  const tbl = t => {
    let out = '', y = t.y;
    // a right-aligned cell ends where its column's gap begins, as PowerPoint's right margin puts it
    const cell = (lines, c, x, top, size, weight, color) => lines.map((l, i) => `<text x="${(c.align === 'end' ? x + c.w - (c === t.cols.at(-1) ? 0 : t.gap) : x).toFixed(1)}" y="${(top + size + i * size * LEAD).toFixed(1)}" font-size="${size}" font-weight="${weight}" fill="${color}"${c.align === 'end' ? ' text-anchor="end"' : ''}>${xml(l)}</text>`).join('');
    let x = t.x;
    t.cols.forEach((c, i) => { out += cell(t.head[i], c, x, y, t.headSize, 400, GREY); x += c.w; });
    y += t.headH;
    out += `<line x1="${t.x}" x2="${t.x + t.w}" y1="${y}" y2="${y}" stroke="${RULE}" stroke-width="1.5"/>`;
    t.rows.forEach((r, ri) => {
      x = t.x;
      t.cols.forEach((c, i) => {
        const sw = swatchOf(t, c, r, x, y);
        if (sw) out += `<line x1="${sw.x}" x2="${(sw.x + sw.w).toFixed(1)}" y1="${sw.y.toFixed(1)}" y2="${sw.y.toFixed(1)}" stroke="${sw.look.stroke}" stroke-width="${sw.look.width}"${sw.look.dash ? ` stroke-dasharray="${sw.look.dash}"` : ''}/>`;
        out += cell(r.lines[i], c, sw ? x + SWATCH + SWATCH_GAP : x, y + t.padY - 2, t.size, r.weight || 400, INK); x += c.w;
      });
      y += r.h;
      out += `<line x1="${t.x}" x2="${t.x + t.w}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${ri === t.rows.length - 1 ? RULE : HAIR}" stroke-width="${ri === t.rows.length - 1 ? 1.5 : 1}"/>`;
    });
    return out;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sc.w}" height="${sc.h}" viewBox="0 0 ${sc.w} ${sc.h}" font-family="${FONT}" role="img" aria-label="${xml(sc.title)}">`
    + `<rect width="${sc.w}" height="${sc.h}" fill="${PAGE}"/>${sc.texts.map(text).join('')}${sc.tables.map(tbl).join('')}${sc.figures.map(fig).join('')}</svg>`;
}

/** A row's line sample before its first line of text, in a column that keeps one: { x, y, w, look } or null. */
function swatchOf(t, c, r, x, top) { return c.swatch && r.look ? { x, y: top + t.padY - 2 + t.size * 0.68, w: SWATCH, look: r.look } : null; }
/** Every swatch of a slide's tables, placed. */
function swatches(sc) {
  const out = [];
  for (const t of sc.tables) {
    let y = t.y + t.headH;
    for (const r of t.rows) { let x = t.x; for (const c of t.cols) { const sw = swatchOf(t, c, r, x, y); if (sw) out.push(sw); x += c.w; } y += r.h; }
  }
  return out;
}

/** Every box a slide draws, { kind, x, y, w, h }: the layout test checks them against the slide's padding and each other. */
export function slideBoxes(sc) {
  return [
    ...sc.texts.map(t => { const w = Math.max(...t.lines.map(l => textWidth(l, t.size))); return { kind: t.role, x: t.anchor === 'end' ? t.x - w : t.x, y: t.y - t.size, w, h: t.lines.length * t.size * LEAD }; }),
    ...sc.figures.map(f => ({ kind: 'figure', x: f.x, y: f.y, w: f.w, h: f.h })),
    ...swatches(sc).map(sw => ({ kind: 'swatch', x: sw.x, y: sw.y - sw.look.width / 2, w: sw.w, h: sw.look.width })),
    ...sc.tables.map(t => ({ kind: 'table', x: t.x, y: t.y, w: t.w, h: t.headH + t.rows.reduce((s, r) => s + r.h, 0) })),
  ];
}

const SVG_EXT = '{96DAC541-7B7A-43D3-8B79-37D633B846F1}';
/**
 * The deck as an editable PowerPoint file: a slide per scene; each text a text box (each line its own paragraph, so it breaks where the
 * picture does), each table a PowerPoint table, each figure a picture. `png(svg)` gives a figure's PNG bytes (lib/figure-draw.mjs svgToPng
 * in the app): PowerPoint draws the SVG, other viewers the PNG. A deck with a figure and no `png` is refused rather than saved without it.
 */
export async function keyResultsPptx(deck, { png = null } = {}) {
  const E = v => Math.round(v * 9525), face = 'Arial', media = [], slides = [];
  const run = (t, size, weight, color) => `<a:r><a:rPr lang="en-US" sz="${Math.round(size * 75)}" b="${weight >= 600 ? 1 : 0}"><a:solidFill><a:srgbClr val="${hex(color)}"/></a:solidFill><a:latin typeface="${face}"/></a:rPr><a:t>${xesc(t)}</a:t></a:r>`;
  const para = (l, size, weight, color, algn = 'l') => `<a:p><a:pPr algn="${algn}"><a:lnSpc><a:spcPts val="${Math.round(size * LEAD * 75)}"/></a:lnSpc></a:pPr>${run(l, size, weight, color)}</a:p>`;
  for (const [si, sc] of deck.slides.entries()) {
    let id = 2;
    const rels = [['slideLayout', '../slideLayouts/slideLayout1.xml']];
    const shape = t => {
      const top = t.y - t.size, hgt = t.lines.length * t.size * LEAD, x = t.anchor === 'end' ? t.x - t.w : t.x;
      return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xesc(t.role)} ${id++}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${E(x)}" y="${E(top)}"/><a:ext cx="${E(t.w)}" cy="${E(hgt)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>`
        + `<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${t.lines.map(l => para(l, t.size, t.weight, t.color, t.anchor === 'end' ? 'r' : 'l')).join('')}</p:txBody></p:sp>`;
    };
    const pic = async f => {
      const bytes = png ? await png(f.svg) : null;
      if (!bytes) throw new Error('Key results: a figure could not be drawn as a picture for PowerPoint');
      const n = media.length + 1, svg = new TextEncoder().encode(f.svg);
      media.push({ name: `ppt/media/image${n}.png`, data: bytes }, { name: `ppt/media/image${n + 1}.svg`, data: svg });
      rels.push(['image', `../media/image${n}.png`], ['image', `../media/image${n + 1}.svg`]);
      const rp = `rId${rels.length - 1}`, rs = `rId${rels.length}`;
      return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Figure ${id++}" descr="${xesc(f.alt || '')}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
        + `<p:blipFill><a:blip r:embed="${rp}"><a:extLst><a:ext uri="${SVG_EXT}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${rs}"/></a:ext></a:extLst></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill>`
        + `<p:spPr><a:xfrm><a:off x="${E(f.x)}" y="${E(f.y)}"/><a:ext cx="${E(f.w)}" cy="${E(f.h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    };
    const grid = t => {
      const line = (w, color) => (w ? `<a:solidFill><a:srgbClr val="${hex(color)}"/></a:solidFill>` : '<a:noFill/>');
      const border = (tag, w, color) => `<a:${tag} w="${E(w)}" cap="flat" cmpd="sng">${line(w, color)}</a:${tag}>`;
      const tc = (lines, c, size, weight, color, lnB, last, span = '') => `<a:tc${span}><a:txBody><a:bodyPr/><a:lstStyle/>${lines.map(l => para(l, size, weight, color, c.align === 'end' ? 'r' : 'l')).join('') || '<a:p/>'}</a:txBody>`
        + `<a:tcPr marL="0" marR="${last ? 0 : E(t.gap)}" marT="${E(t.padY)}" marB="${E(t.padY)}">${border('lnL', 0)}${border('lnR', 0)}${border('lnT', 0)}${border('lnB', lnB?.[0] || 0, lnB?.[1])}<a:noFill/></a:tcPr></a:tc>`;
      const last = i => i === t.cols.length - 1;
      // a column that keeps line samples is two grid columns: the sample's, left empty (the line is drawn over it), and the names'; the
      // head spans both, so every viewer leaves the line its own room whatever cell margins it applies
      const key = t.cols.findIndex(c => c.swatch), kw = SWATCH + SWATCH_GAP;
      const widths = t.cols.flatMap((c, i) => (i === key ? [kw, c.w - kw] : [c.w]));
      const headRow = `<a:tr h="${E(t.headH)}">${t.cols.map((c, i) => (i === key ? tc(t.head[i], c, t.headSize, 400, GREY, [1.5, RULE], false, ' gridSpan="2"') + tc([], c, t.headSize, 400, GREY, [1.5, RULE], false, ' hMerge="1"')
        : tc(t.head[i], c, t.headSize, 400, GREY, [1.5, RULE], last(i)))).join('')}</a:tr>`;
      const body = t.rows.map((r, ri) => { const lnB = ri === t.rows.length - 1 ? [1.5, RULE] : [1, HAIR];
        return `<a:tr h="${E(r.h)}">${t.cols.map((c, i) => (i === key ? tc([], c, t.size, 400, INK, lnB, false) : '') + tc(r.lines[i], c, t.size, r.weight || 400, INK, lnB, last(i))).join('')}</a:tr>`; }).join('');
      const h = t.headH + t.rows.reduce((s, r) => s + r.h, 0);
      return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id++}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>`
        + `<p:xfrm><a:off x="${E(t.x)}" y="${E(t.y)}"/><a:ext cx="${E(t.w)}" cy="${E(h)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr/>`
        + `<a:tblGrid>${widths.map(w => `<a:gridCol w="${E(w)}"/>`).join('')}</a:tblGrid>${headRow}${body}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
    };
    // a table row's line sample, drawn over the table where the picture draws it (a cell cannot hold a line)
    const line = sw => {
      const parts = String(sw.look.dash || '').split(/\s+/).map(Number).filter(v => v > 0), rel = v => Math.round(v / sw.look.width * 100000);
      const dash = parts.length >= 2 ? `<a:custDash>${parts.reduce((a, v, i) => (i % 2 ? a : [...a, `<a:ds d="${rel(v)}" sp="${rel(parts[i + 1] ?? v)}"/>`]), []).join('')}</a:custDash>` : '';
      return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="Key ${id++}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${E(sw.x)}" y="${E(sw.y)}"/><a:ext cx="${E(sw.w)}" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom>`
        + `<a:ln w="${E(sw.look.width)}" cap="flat"><a:solidFill><a:srgbClr val="${hex(sw.look.stroke)}"/></a:solidFill>${dash}</a:ln></p:spPr></p:cxnSp>`;
    };
    const pics = [];
    for (const f of sc.figures) pics.push(await pic(f));
    const xmlOf = `${HEAD}<p:sld ${NS}><p:cSld name="${xesc(sc.title)}"><p:spTree>${TREE}${sc.texts.map(shape).join('')}${sc.tables.map(grid).join('')}${swatches(sc).map(line).join('')}${pics.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    slides.push({ xml: xmlOf, rels, name: `slide${si + 1}` });
  }
  return pptxBytes(pptxParts({ w: SLIDE.w, h: SLIDE.h, unit: 'px', title: deck.title, face, tokens: { color: { ink: INK, page: PAGE, band: '#eeeeee' } }, slides, media }));
}
