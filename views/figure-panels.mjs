// A panel keeps the individual chart's recipe, so later edits to the original do
// not change the composition. Each panel reads the current project at draw time.
import { store$get as get } from "../boot.mjs";
import { lib_html$sanitizeSvg as sanitizeSvg, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { chartSvg, outputStem } from '../lib/output-render.mjs';
import { chartTokens } from '../viewer/results-chart-data.mjs';
import { svgToPng, wrapText, text } from '../lib/figure-draw.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";

const letter = i => i < 26 ? String.fromCharCode(65+i) : String(i+1);

export function compositeSvg(draft, model, medium = 'export') {
  const style = chartTokens(null,medium), w = medium === 'screen' ? 420 : style.width.single;
  const gap = style.pad, step = style.size.label*1.5;
  const panels = draft.panels.map(({code},i) => {
    const r = model(code);
    if (!r.m?.chart) throw new Error('Panel '+letter(i)+': '+(r.error || 'not a chart'));
    const raw = sanitizeSvg(chartSvg(r.m,{width:w,style:chartTokens(r.cat,medium)}));
    const node = new DOMParser().parseFromString(raw,'image/svg+xml').documentElement;
    const [,,width,height] = (node.getAttribute('viewBox') || '').split(/[ ,]+/).map(Number);
    if (!(width > 0 && height > 0)) throw new Error('Panel '+letter(i)+' has no drawable dimensions');
    // A chart can use its own gradient, marker or clip-path definitions.
    const ids = new Map([...node.querySelectorAll('[id]')].map(el => [el.id,'panel'+i+'-'+el.id]));
    for (const el of [node,...node.querySelectorAll('*')]) for (const a of [...el.attributes]) {
      if (a.name === 'id') el.setAttribute('id',ids.get(a.value));
      else if (a.value.includes('#')) el.setAttribute(a.name,a.value.replace(/url\(#([^)]+)\)/g,(all,id) => ids.has(id) ? 'url(#'+ids.get(id)+')' : all));
    }
    return {node,aspect:height/width,heading:wrapText(style,letter(i)+'. '+r.m.spec.title,w)};
  });
  if (panels.length < 2) throw new Error('Add at least two saved figures');
  const cols = Number(draft.columns) === 1 ? 1 : 2, content = [];
  let y = gap;
  for (let i=0;i<panels.length;i+=cols) {
    const row = panels.slice(i,i+cols);
    const header = Math.max(...row.map(p => p.heading.length))*step + gap;
    row.forEach(({node,aspect,heading},j) => {
      const x = gap+j*(w+gap), h = Math.ceil(w*aspect);
      for (const [k,v] of Object.entries({x,y:y+header,width:w,height:h})) node.setAttribute(k,String(v));
      heading.forEach((line,k) => content.push(text(style,x,y+(k+1)*step,line,{role:'head'})));
      content.push(new XMLSerializer().serializeToString(node));
    });
    y += Math.ceil(Math.max(...row.map(p => w*p.aspect)))+header+gap;
  }
  const width = cols*w+(cols+1)*gap;
  const unit = n => medium === 'export' ? (n/72).toFixed(3)+'in' : String(n);
  // on screen the figure fits the page's width (a narrow window scales it down); a file states its print size in inches
  const size = medium === 'export' ? `width="${unit(width)}" height="${unit(y)}"` : `style="width:100%;max-width:${width}px;height:auto"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" font-family="${esc(style.font)}" ${size} viewBox="0 0 ${width} ${y}" role="img"><title>${esc(draft.title)}</title><rect width="100%" height="100%" fill="#ffffff"/>${content.join('')}</svg>`;
}
const drawn = (draft, model, medium) => { try { return {svg:compositeSvg(draft,model,medium)}; } catch(e) { return {error:e.message}; } };
export function panelTitle(host, model) {
  const d = host.nav.composition, ready = d.title.trim() && d.panels.length >= 2;
  const exportFile = async ext => {
    const {svg,error} = drawn(d,model);
    if (!svg) return host.ctx.say?.(error);
    try {
      const data = ext === 'png' ? await svgToPng(svg) : svg;
      if (!data) throw new Error('Unable to render PNG');
      await saveFile(data,outputStem(d)+'.'+ext, ext === 'svg' ? 'image/svg+xml' : 'image/png');
    } catch(e) { host.ctx.say?.(e.message); }
  };
  return {title:'Compose multi-panel figure',back:{label:'Back to Tables and figures',run:host.back},actions:[
    {id:'out-panel-save',label:'Save',icon:'save',role:'primary',disabled:!ready,run:() => {
      const {error} = drawn(d,model); if (error) return host.ctx.say?.(error);
      host.saveRecipe({title:d.title,label:'Multi-panel figure',file:'figure',composition:d});
    }},
    {id:'out-panel-download',label:'Download',icon:'download',menu:true,disabled:!ready,run:b => showMenu(b,['svg','png'].map(ext => ({label:ext.toUpperCase(),run:() => exportFile(ext)})))}]};
}
export function panelEditor(el,host,model) {
  const d = host.nav.composition, recipes = (get().figureRecipes || []).filter(r => r.file === 'figure' && r.code && !r.composition);
  const {svg,error} = drawn(d,model,'screen');
  const title = formField('Figure title',`<input data-panel-title maxlength="160" value="${esc(d.title)}">`,{span:2});
  const columns = formField('Columns',`<select data-panel-cols><option value="1"${d.columns===1?' selected':''}>One</option><option value="2"${d.columns===2?' selected':''}>Two</option></select>`);
  const add = formField('Add a saved figure',`<select data-panel-add><option value="">Choose a figure</option>${recipes.map(r => `<option value="${esc(r.id)}">${esc(r.title)}</option>`).join('')}</select>`);
  const order = d.panels.map((p,i) => formField(letter(i)+', '+p.title,`<select aria-label="Position or remove panel ${letter(i)}" data-panel-pos="${i}">${d.panels.map((_,j) => `<option value="${j}"${i===j?' selected':''}>Position ${j+1}</option>`).join('')}<option value="remove">Remove panel</option></select>`)).join('');
  const preview = svg ? `<section class="an-section" aria-label="Preview"><figure class="chart-fig out-chart"><div class="chart-svg">${svg}</div></figure></section>` : emptyState({icon:'panels',title:recipes.length ? error : 'No saved figures',detail:recipes.length ? '' : 'Save figures in Make a figure to use them as panels.'});
  el.innerHTML = `<section class="an-section"><div class="an-settings">${title}${columns}${add}</div></section>${order ? `<section class="an-section"><h3>Panel order</h3><div class="an-settings">${order}</div></section>` : ''}${preview}`;
  el.querySelector('[data-panel-title]').onchange = e => { d.title = e.target.value.trim(); host.rerender(); };
  el.querySelector('[data-panel-cols]').onchange = e => { d.columns = Number(e.target.value); host.rerender(); };
  el.querySelector('[data-panel-add]').onchange = e => { const r = recipes.find(x => x.id === e.target.value); if (r) d.panels.push({code:r.code,title:r.title}); host.rerender(); };
  for (const select of el.querySelectorAll('[data-panel-pos]')) select.onchange = () => {
    const [p] = d.panels.splice(Number(select.dataset.panelPos),1);
    if (select.value !== 'remove') d.panels.splice(Number(select.value),0,p);
    host.rerender();
  };
}
