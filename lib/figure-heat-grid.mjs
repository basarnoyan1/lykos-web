// A cross-tab drawn as a grid in the house style (plan §4.15j, "Figures"): the rows in blocks under their group (indications under their
// class, the class named once at the left), the columns under one head (Modality), a cell's fill and number from its count, totals at the row
// and column ends in bold, and a scale under the grid. The layout of the GraphPad grids the owner drew for the IJSS spine paper and for the
// Sham review (18 Nov 2026): a sequential blue ramp with white for none, one frame round the cells, column heads set vertically so no word
// is broken.
//
// A heat output opts in with chart.yGroup, chart.cell or chart.totals (lib/output-render.mjs); every other heat chart is drawn as before.
// Cells: { x, y, yg, k, n, known, left, rows }: k the rows (studies) in the cell, n the summed value of the rows that count for it, known how
// many of those had a value, left how many the value leaves out, rows the result rows behind the cell. `vals[r]` is row r's value (null
// where it has none or does not count), `left[r]` whether the value leaves row r out. Every cell and total carries data-rows (its rows), so
// the hover card and a press name all of them, not the first (lib/chart-card.mjs).
import { esc, r1, svgRoot, text, measure, wrapText, sourceBlock, LINE } from './figure-draw.mjs';

/** The GraphPad-style blues of the owner's grids, lightest (one) to darkest (the most). */
export const BLUE_RAMP = ['#dce7f6', '#b0c9ec', '#7fa5dc', '#4f80c8', '#2c5fae', '#173f86', '#0a2258'];
/** The totals' own grades (grid.totalsRamp, owner 25 Nov 2026: "sağ ve alttaki toplamlara da ayrı bir color grade"): greys, the default, or oranges. */
export const GREY_RAMP = ['#efefef', '#d6d6d6', '#b8b8b8', '#969696', '#737373', '#4f4f4f', '#2b2b2b'];
export const ORANGE_RAMP = ['#fdebd8', '#fbd0a6', '#f7ae6f', '#ef8a3e', '#d9671b', '#ad4b0c', '#7a3205'];

const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = rgb => `#${rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
/** The colour at `f` (0 to 1) along the ramp's anchors, mixed in sRGB. */
export function rampAt(ramp, f) {
  const x = Math.max(0, Math.min(1, f)) * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(x)), u = x - i;
  const a = hex(ramp[i]), b = hex(ramp[i + 1]);
  return toHex(a.map((v, j) => v + (b[j] - v) * u));
}
const lightness = c => { const [r, g, b] = hex(c).map(v => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** "2,827": an integer with thousands separated; other numbers to two places at most. */
export const count = v => (v == null || !Number.isFinite(v) ? '' : Number.isInteger(v) ? v.toLocaleString('en-US') : String(Math.round(v * 100) / 100));
// a row named as its group, or as the first word of it ("Pain" in "Pain and headache"), holds the rows coded at the group only
const classOnly = (y, g) => { const a = String(y).trim().toLowerCase(), b = String(g ?? '').trim().toLowerCase(); return !!a && !!b && (a === b || b.startsWith(`${a} `)); };

/**
 * The grid's model: row groups in order of first appearance, the rows of a group by their count (largest first, then by name; the row coded
 * at the group only last), the column groups (a cell's `xg`, Make a figure's Group columns by) by their count, the columns of a group in
 * `order` and then by count, and the totals of each row, each column, each group and the whole, each over the distinct rows behind it (a
 * row in two cells counts once). `sort` 'label' puts the rows, columns and their groups A to Z instead (Not reported and All others last);
 * an "All others (n)" (Make a figure's ten, twenty or thirty most) is always last. Exported for the tests.
 */
export function gridModel(cells, vals = [], left = [], order = [], stat = 'sum', { sort = 'count' } = {}) {
  // n: the rows' summed value, or with `stat` 'median' their median (Make a figure's median cell)
  const mid = xs => { const a = [...xs].sort((x, y) => x - y), h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };
  const sum = rows => { const set = new Set(rows), got = []; let n = 0, known = 0, out = 0; for (const r of set) { if (vals[r] != null) { n += vals[r]; known++; got.push(vals[r]); } if (left[r]) out++; } return { rows: [...set], k: set.size, n: stat === 'median' && got.length ? mid(got) : n, known, left: out }; };
  const key = (g, y) => `${g}\u0000${y}`, xKey = (g, x) => (g ? `${g}\u0000${x}` : String(x));
  const yg = c => c.yg ?? '', xg = c => c.xg ?? '';
  const gather = keyOf => { const m = new Map(); for (const c of cells) { const k = keyOf(c); if (!m.has(k)) m.set(k, []); m.get(k).push(...c.rows); } return new Map([...m].map(([k, rows]) => [k, sum(rows)])); };
  // Make a figure's "All others (95)" (results-chart-data.mjs otherName) last; Not reported last too when the order is A to Z
  const atEnd = v => (/^All others \(\d+\)$/.test(String(v)) ? 1 : 0) + (sort === 'label' && v === 'Not reported' ? 2 : 0);
  // ties by name as the saved grids had them; A to Z reads numbers as numbers
  const named = (a, b) => atEnd(a) - atEnd(b) || (sort === 'label' ? String(a).localeCompare(String(b), undefined, { numeric: true }) : String(a).localeCompare(String(b)));
  const byCount = (tot, a, b) => (sort === 'label' ? 0 : tot(b).k - tot(a).k);
  const groups = [], xGroups = [];
  for (const c of cells) {
    let g = groups.find(x => x.name === yg(c));
    if (!g) groups.push(g = { name: yg(c), ys: [] });
    if (!g.ys.includes(c.y)) g.ys.push(c.y);
    let h = xGroups.find(x => x.name === xg(c));
    if (!h) xGroups.push(h = { name: xg(c), xs: [] });
    if (!h.xs.includes(c.x)) h.xs.push(c.x);
  }
  const yTot = gather(c => key(yg(c), c.y)), xTot = gather(c => xKey(xg(c), c.x)), gTot = gather(yg), xgTot = gather(xg);
  for (const g of groups) g.ys.sort((a, b) => Number(classOnly(a, g.name)) - Number(classOnly(b, g.name)) || atEnd(a) - atEnd(b) || byCount(y => yTot.get(key(g.name, y)), a, b) || named(a, b));
  if (sort === 'label') groups.sort((a, b) => named(a.name, b.name));
  const at = v => { const i = order.findIndex(o => String(o).toLowerCase() === String(v).toLowerCase()); return i < 0 ? Infinity : i; };
  for (const h of xGroups) h.xs.sort((a, b) => at(a) - at(b) || atEnd(a) - atEnd(b) || byCount(x => xTot.get(xKey(h.name, x)), a, b) || named(a, b));
  xGroups.sort((a, b) => atEnd(a.name) - atEnd(b.name) || byCount(g => xgTot.get(g), a.name, b.name) || named(a.name, b.name));
  // the rows behind any part of the grid: a group's subtotal under a column, a row's under a column group
  const over = test => sum(cells.filter(test).flatMap(c => c.rows));
  return { groups, xGroups, xs: xGroups.flatMap(h => h.xs), yTot, xTot, gTot, xgTot, key, xKey, over, all: sum(cells.flatMap(c => c.rows)),
    at: new Map(cells.map(c => [`${yg(c)}\u0000${c.y}\u0000${xKey(xg(c), c.x)}`, c])) };
}

/**
 * The grid as an SVG. `grid` { cell: 'count' | 'value' | 'both' ("n / k"), totals, subtotals (a row of each row group and a column of each
 * column group, where there are two or more), sort ('count' or 'label', gridModel), ramp ('blue' or the style's sequential ramp), log (the
 * fill on a log scale, for patients), kNoun and nNoun (the words of the card and the scale: 'trials', 'patients'), scale (the scale's title),
 * labels (a shorter name for a column or row value: "DBS"), order (the columns' order), yHead and yGroupHead (the heads of the row labels'
 * columns), xHead (the head over the columns), totalsRamp (the row and column totals filled on a grade of their own, scaled to the largest
 * of them, with a second scale under the first: true or 'grey', 'orange', 'blue', or a list of colours lightest first; none keeps them
 * unfilled; subtotals and the grand total stay unfilled), totalsScale (that scale's title) }. A cell's `xg` sets its column under a group's head, as `yg` sets its row. `t` is
 * figureTokens (screen in px, export in pt).
 */
export function heatGrid(cells, vals, { style: t, title = '', source = [], grid = {}, left = [] } = {}) {
  const { cell = 'count', totals = false, log = false, kNoun = 'studies', nNoun = 'patients', labels = {}, xHead = '', yHead = '', yGroupHead = '' } = grid;
  const ramp = grid.ramp === 'blue' ? BLUE_RAMP : (t.seq?.length > 1 ? t.seq.slice(1) : BLUE_RAMP);
  const M = gridModel(cells, vals, left, grid.order || [], grid.stat, { sort: grid.sort }), ls = t.size.label, sm = t.size.small, lh = ls * LINE, P = t.pad || ls * 0.5;
  const name = v => labels[v] ?? String(v);
  const rowName = (y, g) => (classOnly(y, g) ? `${y}, type not coded` : name(y));
  const fillOf = c => (cell === 'value' ? (c.known ? c.n : null) : c.k);
  // no value: '–' where every row is one the value leaves out (its patients are counted in another trial's report), 'NR' where one reports none
  const none = c => (c.left && c.left >= c.k ? '–' : 'NR');
  const shown = c => (cell === 'value' ? (c.known ? count(c.n) : none(c)) : cell === 'both' ? `${c.known ? count(c.n) : none(c)} / ${count(c.k)}` : count(c.k));
  const kWord = k => `${count(k)} ${k === 1 ? kNoun.replace(/s$/, '') : kNoun}`;
  const words = c => [cell !== 'count' || c.known ? (c.known ? (grid.stat === 'median' ? `median ${nNoun} ${count(c.n)}` : `${count(c.n)} ${nNoun}`) : c.left >= c.k ? `${nNoun} counted with another trial` : `${nNoun} not reported`) : '', kWord(c.k)].filter(Boolean).join(', ');
  const allCells = [...M.at.values()];
  const max = Math.max(1, ...allCells.map(fillOf).filter(v => v != null));
  const fracOf = top => v => (log ? (top > 1 ? Math.log(Math.max(1, v)) / Math.log(top) : 1) : v / top);
  const frac = fracOf(max);
  // the row and column totals on a grade of their own (grid.totalsRamp), scaled to the largest of them
  const tr = grid.totalsRamp, tRamp = !totals || !tr ? null : Array.isArray(tr) && tr.length > 1 && tr.every(c => /^#[0-9a-f]{6}$/i.test(c)) ? tr
    : tr === 'blue' ? BLUE_RAMP : tr === 'orange' ? ORANGE_RAMP : GREY_RAMP;
  const tMax = Math.max(1, ...[...M.yTot.values(), ...M.xTot.values()].map(fillOf).filter(v => v != null)), tFrac = fracOf(tMax);
  const hasGroups = M.groups.some(g => g.name), hasXGroups = M.xGroups.some(h => h.name);
  // a subtotal of each group of two or more rows or columns (one of one would repeat it), where there are two groups or more
  const subRows = !!grid.subtotals && totals && hasGroups && M.groups.length > 1, subCols = !!grid.subtotals && totals && hasXGroups && M.xGroups.length > 1;
  // the columns in order: each group's columns, then its subtotal; a slot { xg, x } or { xg, sub: true }
  const slots = M.xGroups.flatMap(h => [...h.xs.map(x => ({ xg: h.name, x })), ...(subCols && h.xs.length > 1 ? [{ xg: h.name, sub: true }] : [])]);
  const inSlot = (c, s) => (c.xg ?? '') === s.xg && (s.sub || c.x === s.x);
  // column heads stand vertically, each at most two lines of whole words (never a word broken)
  const longestWord = (s, role) => Math.max(...String(s).split(/\s+/).map(w => measure(t, w, role)));
  const vLines = label => { let ls2 = wrapText(t, label, Math.max(longestWord(label), ls * 7.5)); if (ls2.length > 2) ls2 = wrapText(t, label, Math.max(longestWord(label), measure(t, label) / 2 + ls)); return ls2; };
  const headOf = s => (s.sub ? { label: 'Subtotal', lines: ['Subtotal'], role: 'head' } : { label: name(s.x), lines: vLines(name(s.x)), role: 'label' });
  const heads = slots.map(headOf);
  const totalHead = { label: 'Total', lines: ['Total'] };
  const all = [...heads, ...(totals ? [totalHead] : [])];
  const headH = Math.max(...all.map(h => Math.max(...h.lines.map(l => measure(t, l, 'head'))))) + ls * 0.5;
  // a column is as wide as its widest number (at the heading weight the totals take) or its head's lines; the totals column its own
  const fit = xs => Math.max(ls * 2.6, ...xs.map(s => measure(t, s, 'head') + ls * 1.2));
  const cw = Math.max(fit([...allCells, ...(totals ? M.xTot.values() : [])].map(shown)), ...heads.filter(h => h.role === 'label').map(h => h.lines.length * lh + ls * 0.5));
  const tw = totals ? Math.max(fit([...M.yTot.values(), M.all].map(shown)), lh + ls * 0.5) : 0;
  const ch = Math.max(t.row, lh + ls * 0.55), gap = ls * 0.55, tgap = ls * 0.8;
  // each slot's width; a column group at least as wide as the longest word of its head, its columns widened alike
  const widths = slots.map(s => (s.sub ? tw : cw));
  const xgLines = M.xGroups.map(h => (h.name ? h.name : ''));
  if (hasXGroups) M.xGroups.forEach(h => {
    const idx = slots.map((s, i) => (s.xg === h.name ? i : -1)).filter(i => i >= 0), span = idx.reduce((a, i) => a + widths[i], 0), need = h.name ? longestWord(h.name, 'head') + ls : 0;
    if (span < need) for (const i of idx) widths[i] += (need - span) / idx.length;
  });
  // the label columns: the group (class), then the row (indication), each up to two lines of whole words
  const wrap2 = (s, room, role = 'label') => { let l = wrapText(t, s, Math.max(longestWord(s, role), room), role); if (l.length > 2) l = wrapText(t, s, Math.max(longestWord(s, role), measure(t, s, role) / 2 + ls), role); return l; };
  const gLines = M.groups.map(g => wrap2(g.name, ls * 13));
  const yLines = M.groups.map(g => g.ys.map(y => wrap2(rowName(y, g.name), ls * 18)));
  const gW = hasGroups ? Math.max(measure(t, yGroupHead, 'head'), ...gLines.flat().map(l => measure(t, l))) + ls * 1.6 : 0;
  const yW = Math.max(measure(t, yHead, 'head'), ...(subRows ? [measure(t, 'Subtotal', 'head')] : []), ...yLines.flat(2).map(l => measure(t, l))) + ls * 1.2;
  const x0 = P + gW + yW, sx = [];
  { let x = x0; slots.forEach((s, i) => { if (i && hasXGroups && s.xg !== slots[i - 1].xg) x += gap; sx.push(x); x += widths[i]; }); }
  const gridW = slots.length ? sx.at(-1) + widths.at(-1) - x0 : 0, totX = x0 + gridW + tgap;
  // the column groups' heads: over each group's columns, up to two lines, a rule under them
  const spanOf = h => { const idx = slots.map((s, i) => (s.xg === h.name ? i : -1)).filter(i => i >= 0); return { a: sx[idx[0]], b: sx[idx.at(-1)] + widths[idx.at(-1)] }; };
  const xgWrapped = M.xGroups.map((h, i) => (xgLines[i] ? wrap2(xgLines[i], spanOf(h).b - spanOf(h).a - ls * 0.4, 'head') : []));
  const xgH = hasXGroups ? Math.max(1, ...xgWrapped.map(l => l.length)) * lh + ls * 0.6 : 0;
  const top = P + (xHead ? lh + ls * 0.6 : 0), gridTop = top + xgH + headH;
  const parts = [];
  if (xHead) {
    parts.push(text(t, x0 + gridW / 2, P + ls, xHead, { anchor: 'middle', role: 'head', cls: 'c-ink c-head' }));
    parts.push(`<line class="c-axis" x1="${r1(x0)}" x2="${r1(x0 + gridW)}" y1="${r1(top - ls * 0.2)}" y2="${r1(top - ls * 0.2)}" stroke="${t.color.axis}" stroke-width="${t.line.axis}"/>`);
  }
  if (hasXGroups) M.xGroups.forEach((h, i) => { if (!xgWrapped[i].length) return;
    const { a, b } = spanOf(h), n = xgWrapped[i].length, base = top + xgH - ls * 0.6 - (n - 1) * lh;
    xgWrapped[i].forEach((l, j) => parts.push(text(t, (a + b) / 2, base + j * lh - ls * 0.2, l, { anchor: 'middle', role: 'head', cls: 'c-ink c-head' })));
    parts.push(`<line class="c-axis" x1="${r1(a)}" x2="${r1(b)}" y1="${r1(top + xgH - ls * 0.2)}" y2="${r1(top + xgH - ls * 0.2)}" stroke="${t.color.axis}" stroke-width="${t.line.axis}"/>`);
  });
  const vHead = (cx, h, role = 'label') => {
    // the lines side by side, each read from the bottom up, their foot just above the grid
    const n = h.lines.length;
    return h.lines.map((l, i) => { const lx = cx + (i - (n - 1) / 2) * lh + ls * 0.35, ly = gridTop - ls * 0.45;
      return text(t, lx, ly, l, { role, cls: role === 'head' ? 'c-ink c-head' : 'c-ink', attrs: `transform="rotate(-90 ${r1(lx)} ${r1(ly)})"` }); }).join('');
  };
  heads.forEach((h, j) => parts.push(vHead(sx[j] + widths[j] / 2, h, h.role)));
  if (totals) parts.push(vHead(totX + tw / 2, totalHead, 'head'));
  if (yGroupHead && hasGroups) parts.push(text(t, P, gridTop - ls * 0.45, yGroupHead, { role: 'head', cls: 'c-ink c-head' }));
  if (yHead) parts.push(text(t, P + gW, gridTop - ls * 0.45, yHead, { role: 'head', cls: 'c-ink c-head' }));
  const markOf = (rows, label, value) => `data-chart-mark="${esc(label)}" data-row="${rows[0] ?? ''}" data-rows="${esc(rows.join(' '))}" data-chart-value="${esc(value)}"`;
  const cellRect = (cx, cy, fill, rows, label, value, w = cw) => {
    const inset = t.unit === 'pt' ? 0.75 : 1.5, paint = fill ? `fill="${fill}"` : 'fill="#ffffff" fill-opacity="0"';
    return `<rect ${markOf(rows, label, value)} class="c-hm${fill ? '' : ' c-empty'}" x="${r1(cx + inset)}" y="${r1(cy + inset)}" width="${r1(w - 2 * inset)}" height="${r1(ch - 2 * inset)}" ${paint}><title>${esc(`${label}: ${value}`)}</title></rect>`;
  };
  const num = (cx, cy, s, dark, bold = false, w = cw) => (s ? text(t, cx + w / 2, cy + ch / 2 + ls * 0.35, s, { anchor: 'middle', role: bold ? 'head' : 'label', cls: dark ? 'c-hm-on' : (bold ? 'c-ink c-head' : 'c-hm-ink'), color: dark ? '#ffffff' : t.color.ink, attrs: 'pointer-events="none"' }) : '');   // the number never takes the pointer from its cell
  // a total or subtotal: no fill, its number in bold, its rows named; a row or column total `graded` is filled from the totals' own grade
  const sumCell = (cx, cy, tt, label, w, graded = false) => {
    if (!tt || !tt.k) return '';
    const v = graded && tRamp ? fillOf(tt) : null, fill = v != null && v > 0 ? rampAt(tRamp, tFrac(v)) : '';
    return cellRect(cx, cy, fill, tt.rows, label, words(tt), w).replace('class="c-hm', `class="c-hm${fill ? ' c-hm-total' : ''}`) + num(cx, cy, shown(tt), !!fill && lightness(fill) < 0.42, true, w);
  };
  const slotName = s => (s.sub ? (s.xg ? `${s.xg}, all` : 'all') : name(s.x));
  const block = (x, cy, ln, role = 'label') => ln.map((l, j) => text(t, x, cy + (j - (ln.length - 1) / 2) * lh + ls * 0.35, l, { role, cls: role === 'head' ? 'c-ink c-head' : 'c-ink' })).join('');
  let y = gridTop;
  M.groups.forEach((g, gi) => {
    if (gi) y += gap;
    const y1 = y;
    g.ys.forEach((yv, k) => {
      const rowLabel = rowName(yv, g.name);
      parts.push(block(P + gW, y + ch / 2, yLines[gi][k]));
      slots.forEach((s, j) => {
        const cx = sx[j], w = widths[j];
        if (s.sub) { parts.push(sumCell(cx, y, M.over(c => (c.yg ?? '') === g.name && c.y === yv && inSlot(c, s)), `${rowLabel}, ${slotName(s)}`, w)); return; }
        const c = M.at.get(`${g.name}\u0000${yv}\u0000${M.xKey(s.xg, s.x)}`); if (!c) return;
        const v = fillOf(c), label = `${rowLabel}, ${name(s.x)}`;
        if (v == null || v <= 0) { parts.push(cellRect(cx, y, '', c.rows, label, words(c), w), num(cx, y, shown(c), false, false, w)); return; }
        const fill = rampAt(ramp, frac(v)), dark = lightness(fill) < 0.42;
        parts.push(cellRect(cx, y, fill, c.rows, label, words(c), w), num(cx, y, shown(c), dark, false, w));
      });
      if (totals) parts.push(sumCell(totX, y, M.yTot.get(M.key(g.name, yv)), `${rowLabel}, all`, tw, true));
      y += ch;
    });
    if (subRows && g.ys.length > 1) {
      parts.push(block(P + gW, y + ch / 2, ['Subtotal'], 'head'));
      slots.forEach((s, j) => parts.push(sumCell(sx[j], y, M.over(c => (c.yg ?? '') === g.name && inSlot(c, s)), `${g.name}, ${slotName(s)}`, widths[j])));
      parts.push(sumCell(totX, y, M.gTot.get(g.name), `${g.name}, all`, tw));
      y += ch;
    }
    if (g.name) parts.push(block(P, (y1 + y) / 2, gLines[gi]));
  });
  // one frame round the cells (the grid's structure, since an empty cell is white)
  parts.push(`<rect class="c-axis" x="${r1(x0)}" y="${r1(gridTop)}" width="${r1(gridW)}" height="${r1(y - gridTop)}" fill="none" stroke="${t.color.axis}" stroke-width="${t.line.axis}"/>`);
  if (totals) {
    y += ls * 0.6;
    parts.push(text(t, P, y + ch / 2 + ls * 0.35, 'Total', { role: 'head', cls: 'c-ink c-head' }));
    slots.forEach((s, j) => parts.push(sumCell(sx[j], y, s.sub ? M.xgTot.get(s.xg) : M.xTot.get(M.xKey(s.xg, s.x)), `${slotName(s)}${s.sub ? '' : ', all'}`, widths[j], !s.sub)));
    parts.push(sumCell(totX, y, M.all, 'All', tw));
    y += ch;
  }
  const right = (totals ? totX + tw : x0 + gridW) + P;
  // the label band (left of the cells, from the heads to the Total row) a screen keeps at the left while a wide grid scrolls (lib/ui-components.mjs cueFigure)
  const pin = t.medium !== 'screen' ? '' : `${r1(x0)} ${r1(top)} ${r1(y)}`;
  // the scale: a bar of the ramp under the columns, ticks, its title centred under it
  const barW = Math.max(ls * 12, gridW - cw), bx = x0 + (gridW - barW) / 2, barH = ls * 1.1, steps = 48;
  const scale = (rp, top, at, title) => {
    y += ls * 1.4;
    for (let i = 0; i < steps; i++) parts.push(`<rect x="${r1(bx + (i * barW) / steps)}" y="${r1(y)}" width="${r1(barW / steps + 0.4)}" height="${r1(barH)}" fill="${rampAt(rp, i / (steps - 1))}"/>`);
    parts.push(`<rect class="c-axis" x="${r1(bx)}" y="${r1(y)}" width="${r1(barW)}" height="${r1(barH)}" fill="none" stroke="${t.color.axis}" stroke-width="${t.line.axis}"/>`);
    const ticks = log ? [1, 3, 10, 30, 100, 300, 1000, 3000].filter(v => v <= top) : niceSteps(top);
    for (const v of ticks) { const tx = bx + at(v) * barW;
      parts.push(`<line class="c-axis" x1="${r1(tx)}" x2="${r1(tx)}" y1="${r1(y + barH)}" y2="${r1(y + barH + ls * 0.4)}" stroke="${t.color.axis}" stroke-width="${t.line.axis}"/>`, text(t, tx, y + barH + ls * 0.4 + ls * 1.05, count(v), { anchor: 'middle' })); }
    y += barH + ls * 0.4 + ls * 1.05 + ls * 1.2;
    parts.push(text(t, bx + barW / 2, y + ls * 0.35, title, { anchor: 'middle' }));
    y += ls * 0.8;
  };
  const noun = cell === 'value' ? nNoun : kNoun, kind = `${log ? 'log' : 'linear'} scale; white = ${log ? 'none' : '0'}`;
  scale(ramp, max, frac, grid.scale || `Number of ${noun} (${kind})`);
  if (tRamp) scale(tRamp, tMax, tFrac, grid.totalsScale || `Row and column totals (${kind})`);
  const items = (Array.isArray(source) ? source : [source]).filter(Boolean);
  if (items.length) { const b = sourceBlock(t, P, y + sm * 0.9, right - 2 * P, items); parts.push(b.svg); y += sm * 0.9 + b.h; }
  const svg = svgRoot(t, right, y + P, parts.join(''), { title });
  return pin ? svg.replace('<svg ', `<svg data-pin="${pin}" `) : svg;
}

/** Up to six whole-number ticks from 0 to the maximum. */
function niceSteps(max) {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(s => max / s <= 3) || Math.ceil(max / 3);
  const out = []; for (let v = 0; v <= max; v += step) out.push(v);
  return out;
}
