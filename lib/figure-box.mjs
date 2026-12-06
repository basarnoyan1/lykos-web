// A box plot in the house style (FIGURE-STYLE §2, plan §4.15j "Make a figure"): one line per group, a box from the first to the third
// quartile, the median a heavier stroke inside it, whiskers to the smallest and largest value, and each value a small dot over it, on a
// ticked axis. The same tokens as the house's dot chart (lib/figure-house-render.mjs houseDot): px on screen, pt in an export. A box
// stands for every row behind it: data-rows names them all, so the hover card and a press name and open each study (lib/chart-card.mjs).
//
// `rows` [{ label, values: [number], rows: [result row], q1, med, q3, lo, hi, said }], made by the caller (counts and quartiles only;
// nothing is fitted).
import { fmtNumber, niceTicks } from './output-charts.mjs';
import { esc, r1, svgRoot, text, lines, labelColumn, rowHeight, sourceBlock, axisLine, hairLine, tick, GAP } from './figure-draw.mjs';

const signed = v => String(fmtNumber(v)).replace(/^-(?=\d)/, '−');

/** The quartiles of `xs` by linear interpolation between order statistics (R's type 7, the default of quantile()). */
export function quartiles(xs) {
  const a = [...xs].filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const q = p => { const h = (a.length - 1) * p, i = Math.floor(h); return a[i] + (h - i) * ((a[i + 1] ?? a[i]) - a[i]); };
  return { lo: a[0], q1: q(0.25), med: q(0.5), q3: q(0.75), hi: a.at(-1), n: a.length };
}

export function houseBox(rows, { style: t, width, title = '', xLabel = '', source = [], violin = false } = {}) {
  const w = width || t.width.single, P = t.pad, ls = t.size.label, sm = t.size.small, gap = ls * GAP;
  const col = labelColumn(t, rows.map(r => r.label), w * 0.4);
  const min = rows.reduce((n,r) => Math.min(n,r.lo),Infinity), max = rows.reduce((n,r) => Math.max(n,r.hi),-Infinity);
  const { ticks, lo, hi } = niceTicks(min, max, 5);
  const x0 = P + col.w, x1 = w - P - ls, X = v => x0 + (x1 - x0) * (v - lo) / (hi - lo || 1);
  const parts = [];
  let y = P;
  rows.forEach((r, k) => {
    const ln = col.lines[k], h = Math.max(rowHeight(t, ln.length), t.row * 1.2), cy = y + h / 2, bh = Math.min(h * 0.62, ls * 1.5);
    parts.push(lines(t, x0 - gap, cy, ln, { anchor: 'end', inner: ln.join(' ') === String(r.label) ? '' : `<title>${esc(r.label)}</title>` }));
    if (violin) {
      const mark = `data-chart-mark="${esc(r.label)}" data-rows="${esc(r.rows.join(' '))}" data-row="${r.rows[0]}" data-chart-value="${esc(r.said)}"`;
      if (r.hi > r.lo) {
        const n = r.values.length, mean = r.values.reduce((a,v) => a + v/n, 0);
        const sd = Math.sqrt(r.values.reduce((a,v) => a + (v-mean)**2/(n-1), 0));
        const bw = .9 * Math.min(sd, (r.q3-r.q1)/1.349 || sd) * n**(-.2);
        const samples = Array.from({length: 81}, (_,j) => {
          const v = r.lo+(r.hi-r.lo)*j/80;
          return [X(v), r.values.reduce((a,z) => a + Math.exp(-.5*((v-z)/bw)**2), 0)];
        });
        const peak = Math.max(...samples.map(s => s[1]));
        const side = sign => samples.map(([x,d]) => `${r1(x)},${r1(cy+sign*d/peak*bh/2)}`);
        parts.push(`<polygon ${mark} points="${side(1).concat(side(-1).reverse()).join(' ')}" fill="${t.cat[0]}" stroke="${t.color.ink}" stroke-width="${t.line.axis}"><title>${esc(r.said)}</title></polygon>`);
      } else parts.push(`<circle ${mark} cx="${r1(X(r.med))}" cy="${r1(cy)}" r="${t.dot}" fill="${t.cat[0]}"/>`);
      parts.push(axisLine(t, X(r.med), cy-bh/2, X(r.med), cy+bh/2));
      y += h;
      return;
    }
    parts.push(hairLine(t, X(r.lo), cy, X(r.q1), cy), hairLine(t, X(r.q3), cy, X(r.hi), cy));
    parts.push(axisLine(t, X(r.lo), cy - bh / 4, X(r.lo), cy + bh / 4), axisLine(t, X(r.hi), cy - bh / 4, X(r.hi), cy + bh / 4));
    // the box is the mark: its rows, its label and what it holds in words
    parts.push(`<rect data-chart-mark="${esc(r.label)}" data-row="${r.rows[0] ?? ''}" data-rows="${esc(r.rows.join(' '))}" data-chart-value="${esc(r.said)}" class="c-bar" x="${r1(X(r.q1))}" y="${r1(cy - bh / 2)}" width="${r1(Math.max(1, X(r.q3) - X(r.q1)))}" height="${r1(bh)}" fill="${t.color.fill || '#d9d9d9'}" stroke="${t.color.ink}" stroke-width="${t.line.axis}"><title>${esc(`${r.label}: ${r.said}`)}</title></rect>`);
    parts.push(axisLine(t, X(r.med), cy - bh / 2, X(r.med), cy + bh / 2, { width: t.line.axis * 2.2 }).replace('<line', '<line pointer-events="none"'));
    for (const v of r.values) parts.push(`<circle pointer-events="none" class="c-dot" cx="${r1(X(v))}" cy="${r1(cy)}" r="${r1(t.dot * 0.55)}" fill="${t.color.ink}" fill-opacity="0.55"/>`);
    y += h;
  });
  parts.push(axisLine(t, x0, y, x1, y));
  for (const v of ticks) parts.push(tick(t, X(v), y), text(t, X(v), y + sm * 1.45, signed(v), { anchor: 'middle', role: 'small', cls: 'c-ink', color: t.color.ink }));
  y += sm * 1.45;
  if (xLabel) { parts.push(text(t, x0, y + sm * 1.5, xLabel, { role: 'small', cls: 'c-mute' })); y += sm * 1.9; }
  const items = [...(Array.isArray(source) ? source : [source]).filter(Boolean), ...col.keys.map(k => `${k.key} ${k.label}`)];
  if (items.length) { const b = sourceBlock(t, P, y + sm * 0.9, w - 2 * P, items); parts.push(b.svg); y += sm * 0.9 + b.h; }
  return svgRoot(t, w, y + P, parts.join(''), { title: title || xLabel });
}
