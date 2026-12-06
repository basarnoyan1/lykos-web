import { niceTicks, fmtNumber } from './output-charts.mjs';
import { esc, r1, svgRoot, text, axisLine, sourceBlock } from './figure-draw.mjs';

export function trajectorySvg(rows, { style: t, width, title, xLabel, yLabel, source = [] }) {
  const w = width || t.width.single, sm = t.size.small, pad = t.pad;
  const left = pad + 5 * sm, right = w-pad-sm, top = pad+2*sm, bottom = top+w*.52;
  const bounds = key => {
    let min = Infinity, max = -Infinity;
    for (const group of rows) for (const p of group.points) { min = Math.min(min,p[key]); max = Math.max(max,p[key]); }
    return niceTicks(min,max,5);
  };
  const x = bounds('time'), y = bounds('value');
  const scale = (n,axis,a,b) => a + (b-a)*(n-axis.lo)/(axis.hi-axis.lo || 1);
  const X = n => scale(n,x,left,right), Y = n => scale(n,y,bottom,top);
  const parts = [text(t,left,top-sm,yLabel), axisLine(t,left,top,left,bottom), axisLine(t,left,bottom,right,bottom)];
  for (const v of y.ticks) parts.push(text(t,left-sm/2,Y(v)+sm/3,fmtNumber(v),{anchor:'end',role:'small'}));
  for (const v of x.ticks) parts.push(text(t,X(v),bottom+sm*1.4,fmtNumber(v),{anchor:'middle',role:'small'}));
  rows.forEach(({label,points},i) => {
    const color = t.cat[i % t.cat.length];
    parts.push(`<polyline fill="none" stroke="${color}" stroke-width="${t.line.axis}" points="${points.map(p => r1(X(p.time))+','+r1(Y(p.value))).join(' ')}"><title>${esc(label)}</title></polyline>`);
    for (const p of points) parts.push(`<circle data-chart-mark="${esc(label)}" data-row="${p.row}" cx="${r1(X(p.time))}" cy="${r1(Y(p.value))}" r="${r1(t.dot*.8)}" fill="${color}"><title>${esc(label)}: ${p.time}, ${p.value}</title></circle>`);
  });
  parts.push(text(t,(left+right)/2,bottom+sm*3,xLabel,{anchor:'middle'}));
  const foot = sourceBlock(t,pad,bottom+sm*4,w-2*pad,source);
  return svgRoot(t,w,bottom+sm*4+foot.h+pad,parts.join('')+foot.svg,{title});
}
