// Slide charts: a presentation table drawn as a picture for a talk (plan: presentation mode, Talk view).
// Pure: no DOM, no store. A table is { columns: [name], rows: [[cell]] } as presentation blocks keep it.
// These are screen visuals for a room, not publication figures: large type, one colour per group, and
// colours given by CSS classes (presentation.css) so the light and dark themes both read.
//
//   parseInterval(text)               -> { value, lo, hi } for "0.34 (0.15 to 0.52)", "0·34 (0·15–0·52)", or null
//   slideChartOptions(columns, rows)  -> [{ id, kind, label }]: the charts this table can be drawn as, best first
//   slideChart(columns, rows, id, o)  -> { svg, pages, page, total } or null; o = { page, perPage, title }
import { lib_text$esc as esc } from "../boot.mjs";
import { textWidth, wrap } from './textwidth.mjs';

const NUM = String.raw`[-−]?\d+(?:[.·]\d+)?`;
const INTERVAL = new RegExp(String.raw`^\s*(${NUM})\s*%?\s*\(\s*(?:[A-Za-z][\w-]*\s+)?(${NUM})\s*%?\s*(?:to|,|;|[–—](?=\s*[-−]?\d))\s*(${NUM})\s*%?\s*\)`, 'i');
const num = s => Number(String(s).replace('−', '-').replace('·', '.'));

export function parseInterval(text) {
  const m = INTERVAL.exec(String(text ?? ''));
  if (!m) return null;
  const [value, lo, hi] = [m[1], m[2], m[3]].map(num);
  // an estimate lies inside its interval: "3.80 (4, 55)" is a statistic with its degrees of freedom
  return [value, lo, hi].every(Number.isFinite) && lo <= value && value <= hi ? { value, lo, hi } : null;
}

const plainNumber = s => /^\s*[-−]?\d+(?:[.·]\d+)?\s*$/.test(String(s ?? '')) ? num(s) : null;
const filled = rows => col => rows.map(r => r[col]).filter(v => String(v ?? '').trim());
// columns whose numbers are not amounts: degrees of freedom, years, p values, identifiers
const NOT_AMOUNT = /(^|\W)(df|year|no\.|id|code|p|p,.*|p value)(\W|$)|\bdf\b/i;
const SUMMARY = /^(all|overall|all trials|all indications|all studies|total|pooled)$/i;
const LEVEL_ORDER = ['low', 'some concerns', 'moderate', 'unclear', 'serious', 'high', 'critical', 'no information', 'not reported'];
const TONE = { low: 'good', 'some concerns': 'warn', moderate: 'warn', unclear: 'warn', serious: 'bad', high: 'bad', critical: 'bad' };

function columnKinds(columns, rows) {
  const cells = filled(rows);
  return columns.map((name, i) => {
    const v = cells(i);
    if (!v.length) return { name, i, kind: 'empty' };
    const intervals = v.filter(x => parseInterval(x)).length;
    if (intervals >= 2 && intervals >= v.length / 2) return { name, i, kind: 'interval' };
    if (v.every(x => /^\s*\d+(?:\s*\/\s*\d+)+\s*$/.test(x))) return { name, i, kind: 'ratio' };
    const numbers = v.map(plainNumber);
    if (numbers.every(x => x != null)) {
      const counts = numbers.every(x => Number.isInteger(x) && x >= 0);
      return { name, i, kind: counts && !NOT_AMOUNT.test(name) ? 'count' : 'number' };
    }
    const distinct = new Set(v.map(x => String(x).trim().toLowerCase()));
    if (distinct.size <= 5 && distinct.size < v.length / 1.5 && v.every(x => String(x).length <= 24 && !/\d/.test(x))) return { name, i, kind: 'level', distinct };
    return { name, i, kind: 'text' };
  });
}

// An estimate column followed by its lower and upper limits ("Sham SMCR", "95% CI lower", "95% CI upper").
function splitIntervals(kinds) {
  const out = [];
  for (let i = 0; i + 2 < kinds.length; i++) {
    const [e, lo, hi] = kinds.slice(i, i + 3);
    if ([e, lo, hi].every(k => k.kind === 'number' || k.kind === 'count') && !/lower|upper/i.test(e.name) && /lower/i.test(lo.name) && /upper/i.test(hi.name)) out.push([e.i, lo.i, hi.i]);
  }
  return out;
}

// Columns of judgements on one scale (risk of bias domains): each shares most of its words with two others.
function judgementColumns(kinds) {
  const levels = kinds.filter(k => k.kind === 'level' && k.i > 0);
  const shared = (a, b) => [...a.distinct].filter(w => b.distinct.has(w)).length >= Math.ceil(a.distinct.size / 2);
  const keep = levels.filter(a => levels.filter(b => b !== a && shared(a, b)).length >= 2);
  const words = new Set(keep.flatMap(k => [...k.distinct]));
  return keep.length >= 3 && words.size <= 7 ? keep : [];
}

export function slideChartOptions(columns = [], rows = []) {
  if (!Array.isArray(columns) || !Array.isArray(rows) || rows.length < 2) return [];
  const kinds = columnKinds(columns, rows), out = [];
  for (const [e, lo, hi] of splitIntervals(kinds)) out.push({ id: `split:${e},${lo},${hi}`, kind: 'interval', label: columns[e] });
  for (const k of kinds) if (k.kind === 'interval') out.push({ id: `interval:${k.i}`, kind: 'interval', label: k.name });
  const levels = judgementColumns(kinds);
  if (levels.length) out.push({ id: 'levels', kind: 'levels', label: `${levels[0].name} to ${levels.at(-1).name}` });
  for (const k of kinds) if (k.kind === 'count' && k.i > 0) out.push({ id: `count:${k.i}`, kind: 'bar', label: k.name });
  return out;
}

// The words that name a row: the text columns before the first value column. The most specific one names the row and
// the ones before it its group, while there are few groups ("All indications, Modality" over "Cell therapy").
function rowNames(columns, rows, first) {
  const kinds = columnKinds(columns, rows), value = (r, i) => String(r[i] ?? '').trim();
  let names = kinds.slice(0, first).filter(k => k.kind === 'text' || k.kind === 'level').map(k => k.i);
  if (!names.length) names = [0];
  // a column that is the same in every row says nothing about the row
  const varying = names.length > 1 ? names.filter(i => new Set(rows.map(r => value(r, i))).size > 1) : names;
  const cols = varying.length ? varying : names;
  const groupOf = n => r => cols.slice(0, n).map(i => value(r, i)).filter(Boolean).join(', ');
  let lead = 0;
  for (let n = cols.length - 1; n >= 1; n--) {
    const count = new Set(rows.map(groupOf(n))).size;
    if (count > 1 && count <= 16 && count <= rows.length / 2) { lead = n; break; }
  }
  const group = groupOf(lead);
  return rows.map(r => {
    const parts = cols.slice(lead).map(i => value(r, i)).filter(Boolean);
    const named = cols.map(i => value(r, i)).filter(Boolean);
    return { group: lead ? group(r) : '', label: parts.join(', ') || group(r) || '–', lead: parts[0] || named.at(-1) || '' };
  });
}

// Colours follow the groups of the whole table, so a group keeps its colour from page to page.
function toned(items) {
  const groups = [...new Set(items.map(x => x.group))];
  return items.map(x => ({ ...x, tone: groups.length > 1 ? groups.indexOf(x.group) : 0 }));
}

// Drawn at 1 unit = 1 CSS pixel in a meeting (presentation.css caps Fit there), so the type reads at the app's own sizes.
const W = 960, PAD = 16, FS = 15, SMALL = 13, ROW = 30, LINE = 18;
export const SLIDE_CHART_WIDTH = W;
export const SLIDE_CHART_ROW = ROW;
const f1 = v => Math.round(v * 10) / 10;
const fmt = v => {
  if (!Number.isFinite(v)) return '';
  const a = Math.abs(v), d = a >= 100 || Number.isInteger(v) ? 0 : a >= 10 ? 1 : 2;
  return v.toFixed(d).replace('-', '−');
};

function ticksOf(lo, hi, n = 5) {
  if (!(hi > lo)) { hi = lo + 1; }
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => s >= raw) || raw;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, out = [];
  for (let t = a; t <= b + step / 1e6; t += step) out.push(Math.round(t / step) * step);
  return { ticks: out, lo: a, hi: b };
}

function frame(height, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="slide-chart" viewBox="0 0 ${W} ${f1(height)}" width="${W}" height="${f1(height)}" role="img" aria-label="${esc(title)}" font-size="${FS}"><title>${esc(title)}</title>${body}</svg>`;
}

function page(items, { page = 1, perPage = Infinity }) {
  const pages = Math.max(1, Math.ceil(items.length / perPage)), at = Math.min(Math.max(1, page), pages);
  return { shown: Number.isFinite(perPage) ? items.slice((at - 1) * perPage, at * perPage) : items, pages, page: at };
}

// Rows in their groups: a heading when the group changes, carried to the top of a later page.
function lines(items, labelW) {
  const out = []; let last = null;
  for (const x of items) {
    if (x.group && x.group !== last) out.push({ heading: x.group, height: ROW });
    last = x.group;
    // a long name wraps to more lines rather than leaving the slide
    const wrapped = wrap(x.label, labelW - 12, FS);
    out.push({ ...x, wrapped, height: ROW + (wrapped.length - 1) * LINE });
  }
  return out;
}

// A name in its lines, centred on the row's middle.
const nameText = (x, right, cy, bold) => `<text x="${right}" y="${f1(cy + 5 - (x.wrapped.length - 1) * LINE / 2)}" text-anchor="end" class="slide-ink"${bold ? ' font-weight="600"' : ''}>`
  + x.wrapped.map((line, i) => `<tspan x="${right}" dy="${i ? LINE : 0}">${esc(line)}</tspan>`).join('') + '</text>';
const labelWidth = items => Math.min(W * 0.4, Math.max(120, ...items.map(x => textWidth(x.label, FS) + 12), ...items.map(x => Math.min(W * 0.4, textWidth(x.group || '', FS) + 12))));

function intervalChart(columns, rows, id, opts) {
  const [, spec] = id.split(':'), cols = spec.split(',').map(Number);
  const read = cols.length === 3
    ? r => { const [value, lo, hi] = cols.map(c => plainNumber(r[c])); return [value, lo, hi].every(v => v != null) && lo <= hi ? { value, lo, hi } : null; }
    : r => parseInterval(r[cols[0]]);
  const names = rowNames(columns, rows, Math.min(...cols));
  const items = rows.map((r, i) => {
    const est = read(r), raw = String(r[cols[0]] ?? '').trim();
    return { ...names[i], index: i, est, note: est ? '' : raw.replace(/\s+/g, ' ').slice(0, 40), summary: SUMMARY.test(names[i].lead) };
  }).filter(x => x.est || x.note);
  if (!items.some(x => x.est)) return null;
  const { shown, pages, page: at } = page(toned(items), opts);
  const labelW = labelWidth(items), out = lines(shown, labelW);
  // one scale for every page, so a slide and the next compare
  const all = items.filter(x => x.est).map(x => x.est), { ticks, lo, hi } = ticksOf(Math.min(0, ...all.map(e => e.lo)), Math.max(0, ...all.map(e => e.hi)));
  const text = x => x.est ? `${fmt(x.est.value)} (${fmt(x.est.lo)} to ${fmt(x.est.hi)})` : x.note;
  const valueW = Math.max(120, ...out.filter(x => !x.heading).map(x => textWidth(text(x), FS) + 16));
  const x0 = PAD + labelW, plotW = W - x0 - PAD - valueW - 12, X = v => x0 + plotW * (v - lo) / (hi - lo);
  const top = 8, body = [], marks = []; let y = top;
  for (const x of out) {
    if (x.heading != null) { body.push(`<text x="${PAD}" y="${y + ROW / 2 + 6}" font-weight="600" class="slide-ink">${esc(x.heading)}</text>`); y += ROW; continue; }
    const cy = y + x.height / 2, tone = x.summary ? 'slide-ink' : `slide-c${x.tone % 6}`;
    body.push(nameText(x, x0 - 12, cy, x.summary));
    if (x.est) {
      const { value, lo: l, hi: h } = x.est, readout = `${x.group ? x.group + ', ' : ''}${x.label}: ${text(x)}`;
      marks.push(x.summary
        ? `<g data-row="${x.index}" class="${tone}"><polygon points="${f1(X(l))},${cy} ${f1(X(value))},${cy - 9} ${f1(X(h))},${cy} ${f1(X(value))},${cy + 9}" class="slide-fill"/><title>${esc(readout)}</title></g>`
        : `<g data-row="${x.index}" class="${tone}"><line x1="${f1(X(l))}" y1="${cy}" x2="${f1(X(h))}" y2="${cy}" class="slide-stroke" stroke-width="3" stroke-linecap="round"/><circle cx="${f1(X(value))}" cy="${cy}" r="6" class="slide-fill"/><title>${esc(readout)}</title></g>`);
    }
    body.push(`<text x="${W - PAD}" y="${cy + 6}" text-anchor="end" class="${x.est ? 'slide-ink' : 'slide-mute'}"${x.summary ? ' font-weight="600"' : ''}>${esc(text(x))}</text>`);
    y += x.height;
  }
  const grid = ticks.map(t => `<line x1="${f1(X(t))}" y1="${top}" x2="${f1(X(t))}" y2="${y}" class="slide-grid"/><text x="${f1(X(t))}" y="${y + 22}" text-anchor="middle" font-size="${SMALL}" class="slide-mute">${esc(fmt(t))}</text>`);
  const zero = lo <= 0 && hi >= 0 ? `<line x1="${f1(X(0))}" y1="${top}" x2="${f1(X(0))}" y2="${y}" class="slide-axis" stroke-width="2"/>` : '';
  const axisLabel = `<text x="${f1(x0 + plotW / 2)}" y="${y + 46}" text-anchor="middle" font-size="${SMALL}" class="slide-mute">${esc(columns[cols[0]])}</text>`;
  return { svg: frame(y + 58, grid.join('') + zero + body.join('') + marks.join('') + axisLabel, opts.title || columns[cols[0]]), pages, page: at, total: items.length };
}

function barChart(columns, rows, id, opts) {
  const col = Number(id.split(':')[1]);
  const names = rowNames(columns, rows, col);
  const items = rows.map((r, i) => ({ ...names[i], index: i, value: plainNumber(r[col]) })).filter(x => x.value != null && !SUMMARY.test(x.lead));
  if (!items.length) return null;
  const { shown, pages, page: at } = page(toned(items), opts);
  const labelW = labelWidth(items), out = lines(shown, labelW), max = Math.max(1, ...items.map(x => x.value));
  const valueW = Math.max(56, ...items.map(x => textWidth(fmt(x.value), FS) + 14));
  const x0 = PAD + labelW, plotW = W - x0 - PAD - valueW, top = 8, body = []; let y = top;
  for (const x of out) {
    if (x.heading != null) { body.push(`<text x="${PAD}" y="${y + ROW / 2 + 6}" font-weight="600" class="slide-ink">${esc(x.heading)}</text>`); y += ROW; continue; }
    const len = plotW * x.value / max, cy = y + x.height / 2;
    body.push(nameText(x, x0 - 12, cy),
      `<g data-row="${x.index}" class="slide-c${x.tone % 6}"><rect x="${x0}" y="${f1(cy - ROW / 2 + 5)}" width="${f1(Math.max(2, len))}" height="${ROW - 10}" rx="4" class="slide-fill"/><title>${esc(`${x.group ? x.group + ', ' : ''}${x.label}: ${fmt(x.value)}`)}</title></g>`,
      `<text x="${f1(x0 + len + 8)}" y="${cy + 6}" class="slide-ink">${esc(fmt(x.value))}</text>`);
    y += x.height;
  }
  const axisLabel = `<text x="${f1(x0 + plotW / 2)}" y="${y + 24}" text-anchor="middle" font-size="${SMALL}" class="slide-mute">${esc(columns[col])}</text>`;
  return { svg: frame(y + 36, `<line x1="${x0}" y1="${top}" x2="${x0}" y2="${y}" class="slide-axis" stroke-width="2"/>` + body.join('') + axisLabel, opts.title || columns[col]), pages, page: at, total: items.length };
}

// Judgements across several columns (risk of bias domains): one 100% bar per column, a segment per level.
function levelsChart(columns, rows, opts) {
  const kinds = judgementColumns(columnKinds(columns, rows));
  const words = new Map();
  for (const k of kinds) for (const r of rows) { const v = String(r[k.i] ?? '').trim(); if (v && !words.has(v.toLowerCase())) words.set(v.toLowerCase(), v); }
  const rank = w => { const i = LEVEL_ORDER.indexOf(w); return i < 0 ? LEVEL_ORDER.length : i; };
  const levels = [...words.keys()].sort((a, b) => rank(a) - rank(b));
  const toneOf = (w, i) => TONE[w] ? `slide-${TONE[w]}` : `slide-c${i % 6}`;
  const labelW = Math.min(W * 0.36, Math.max(120, ...kinds.map(k => textWidth(k.name, FS) + 12)));
  const x0 = PAD + labelW, plotW = W - x0 - PAD, body = [];
  // the key first, so the colours are read before the bars
  let kx = x0, y = 8;
  levels.forEach((w, i) => {
    const name = words.get(w);
    body.push(`<g class="${toneOf(w, i)}"><rect x="${f1(kx)}" y="${y + 4}" width="16" height="16" rx="3" class="slide-fill"/></g><text x="${f1(kx + 22)}" y="${y + 18}" font-size="${SMALL}" class="slide-ink">${esc(name)}</text>`);
    kx += 22 + textWidth(name, SMALL) + 24;
  });
  y += 36;
  for (const k of kinds) {
    const members = new Map(levels.map(w => [w, []]));
    rows.forEach((r, index) => members.get(String(r[k.i] ?? '').trim().toLowerCase())?.push(index));
    const counts = levels.map(w => members.get(w).length), n = counts.reduce((a, b) => a + b, 0) || 1;
    body.push(`<text x="${x0 - 12}" y="${y + ROW / 2 + 6}" text-anchor="end" class="slide-ink">${esc(k.name)}</text>`);
    let acc = 0;
    counts.forEach((c, i) => {
      if (!c) return;
      const x = x0 + plotW * acc / n, w = plotW * c / n;
      body.push(`<g data-rows="${members.get(levels[i]).join(' ')}" class="${toneOf(levels[i], i)}"><rect x="${f1(x)}" y="${y + 4}" width="${f1(w)}" height="${ROW - 8}" class="slide-fill"/><title>${esc(`${k.name}, ${words.get(levels[i])}: ${c} of ${n}`)}</title></g>`);
      if (w > textWidth(String(c), SMALL) + 10) body.push(`<text x="${f1(x + w / 2)}" y="${y + ROW / 2 + 5}" text-anchor="middle" font-size="${SMALL}" class="slide-on">${c}</text>`);
      acc += c;
    });
    y += ROW + 4;
  }
  return { svg: frame(y + 8, body.join(''), opts.title || 'Judgements'), pages: 1, page: 1, total: kinds.length };
}

// A default should describe the table as a whole. An author can still select any
// offered series when a slide intentionally focuses on one outcome or count.
export function defaultSlideChart(columns, options) {
  const intervals = options.filter(o => o.kind === 'interval');
  if (intervals.length) {
    if (intervals.length !== 1 || /median|range|IQR/i.test(intervals[0].label)) return null;
    return intervals[0];
  }
  if (options[0]?.kind === 'levels') return options[0];
  return options.length === 1 && columns.length === 2 ? options[0] : null;
}

export function slideChart(columns = [], rows = [], id = '', opts = {}) {
  const options = slideChartOptions(columns, rows);
  const choice = options.find(o => o.id === id) || (id ? null : defaultSlideChart(columns, options));
  if (!choice) return null;
  const o = { page: 1, perPage: Infinity, ...opts };
  if (choice.kind === 'levels') return levelsChart(columns, rows, o);
  if (choice.kind === 'bar') return barChart(columns, rows, choice.id, o);
  return intervalChart(columns, rows, choice.id, o);
}
