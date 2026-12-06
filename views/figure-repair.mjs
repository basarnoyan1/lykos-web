import { lib_text$esc as esc } from "../boot.mjs";
import { outputTitle } from '../lib/output-record.mjs';
import { lib_ui_actions$uiNotice as uiNotice } from "../boot.mjs";
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { chartSources, sourceTable, usable } from '../viewer/results-chart-data.mjs';
import { KINDS, choicesOf, columnsFor, isChoice, savedFieldProblem } from '../viewer/results-figure-kinds.mjs';

/** Edit a copy of the saved address. The original only supplies labels for comparison. */
export function repairFigure(el, snap, code, problem, preview, recipeId) {
  const original = new URLSearchParams(code), draft = new URLSearchParams(code);
  const outputs = snap.outputs.filter(o => o.id !== recipeId && usable(o));
  const sources = chartSources(snap).filter(s => !['output', 'joined'].includes(s.id))
    .map(s => [s.id, s.label]).concat(outputs.map(o => ['out:' + o.id, outputTitle(o)]));
  const outputOptions = outputs.map(o => [o.id, outputTitle(o)]);
  const sourceOf = p => p.get('data') || 'studies';
  const fields = (key, name, options, value, before) => {
    const label = name + (before ? ' (saved as ' + before + ')' : '');
    const select = `<select aria-label="${esc(label)}" data-repair-field="${esc(key)}"><option value="" disabled${options.some(([v]) => v === value) ? '' : ' selected'}>Choose…</option>${options.filter(([v]) => v !== '').map(([v, text]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
    return formField(label, select);
  };
  function draw(focusKey) {
    const src = sourceOf(draft), join = draft.get('join') || '', kind = KINDS.find(k => k.id === draft.get('kind'));
    const output = src.startsWith('out:') ? src.slice(4) : '';
    const hasSource = sources.some(([id]) => id === src);
    const hasJoin = !join || (output && outputs.some(o => o.id === join));
    const table = hasSource && hasJoin ? sourceTable(snap, output ? join ? 'joined' : 'output' : src, { a: output, b: join }) : null;
    const originalSource = sourceOf(original), sourceName = sources.find(([id]) => id === originalSource)?.[1] || originalSource;
    let html = fields('data', 'Data source', sources, src, sourceName);
    if (original.get('join')) html += fields('join', 'Joined output', outputOptions, join, original.get('join'));
    if (!KINDS.some(k => k.id === original.get('kind'))) html += fields('kind', 'Chart type', KINDS.map(k => [k.id, k.label]), draft.get('kind'), original.get('kind'));
    if (table && kind) {
      const picks = Object.fromEntries(kind.fields.map(f => [f.key, draft.get('f.' + f.key) || '']));
      for (const f of kind.fields) {
        const key = 'f.' + f.key, before = original.get(key);
        if (!before) continue;
        const options = isChoice(f) ? choicesOf(f, table, picks) : columnsFor(table, f).map(c => [c.label, c.label]);
        html += fields(key, f.head, options, draft.get(key), before);
      }
      if (original.get('where')) html += fields('where', 'Filter column', table.columns.map(c => [c.label, c.label]), draft.get('where'), original.get('where'));
    }
    const issue = !table ? 'Choose the source for the repaired figure.' : !kind ? 'Choose a chart type.' : savedFieldProblem(kind, table, draft);
    el.innerHTML = uiNotice({ id: 'out-recipe-problem', label: 'Saved figure', text: issue || 'The selected fields are ready to preview. Saving the preview creates a new figure.',
      actions: [{ id: 'out-recipe-repair', label: 'Preview repaired copy', disabled: !!issue }] })
      + `<div class="panel-body"><p>${esc(problem)}</p><div class="rp-form">${html}</div></div>`;
    const controls = [...el.querySelectorAll('[data-repair-field]')];
    for (const control of controls) control.onchange = () => {
      const key = control.dataset.repairField;
      draft.set(key, control.value);
      draw(key);
    };
    controls.find(c => c.dataset.repairField === focusKey)?.focus({ preventScroll: true });
    el.querySelector('#out-recipe-repair').onclick = () => { if (!issue) preview(draft.toString()); };
  }
  draw();
}
