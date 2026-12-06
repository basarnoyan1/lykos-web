import { store$get as get } from "../boot.mjs";
import { lib_datasets$datasets as datasets, lib_datasets$queryDataset as queryDataset } from "../boot.mjs";
import { queryColumns, SOURCES } from '../lib/project-query.mjs';
import { chartFields, sourceLabel } from '../lib/output-spec.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { chartColumnFields } from './output-chart-fields.mjs';
import { lib_ui_components$formField as formField } from "../boot.mjs";

// The imported cells belong to the slide. Its output editor reads them through
// the usual query renderer without creating a project dataset.
export const presentationDatasetId = 'presentation:table';
export const presentationColumnId = index => 'slide_column_' + (index + 1);

export function presentationTableState(state, { columns, rows }) {
  const datasetColumns = columns.map((label, i) => ({ id: presentationColumnId(i), label: label.trim() || `Column ${i + 1}`, type: 'text' }));
  const dataset = {
    id: presentationDatasetId,
    name: 'Imported table',
    columns: datasetColumns,
    rows: rows.map(row => Object.fromEntries(datasetColumns.map(({ id }, i) => [id, row[i] ?? '']))),
  };
  return { ...state, datasets: [dataset, ...(state.datasets || [])] };
}

export async function readPresentationImage(file) {
  const image = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error('The figure could not be read.'));
    reader.readAsDataURL(file);
  });
  if (!/^data:image\/(svg\+xml|png|jpeg|webp);base64,/i.test(image)) throw Error('Choose an SVG, PNG, JPEG, or WebP figure.');
  const probe = new Image();
  probe.src = image;
  await probe.decode();
  return { image, fileName: file.name };
}


const opt = (value, current, label) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;

export function slideDataSettings(s, spec) {
  const query = spec.query, dataset = query.from === 'dataset' && queryDataset(s, query.dataset);
  const selected = query.from === 'dataset' ? 'dataset:' + (dataset?.id || query.dataset) : query.from || 'studies';
  const choices = [...Object.keys(SOURCES).filter(key => key !== 'dataset').map(key => [key, sourceLabel({ query: { from: key } })]),
    ...datasets(s).map(d => ['dataset:' + d.id, d.name])];
  if (!choices.some(([key]) => key === selected)) choices.unshift([selected, sourceLabel(spec, s)]);
  return formField('Data', `<select data-slide-data>${choices.map(([key, name]) => opt(key, selected, name)).join('')}</select>`)
    + (typeof query.where !== 'object' ? formField('Filter rows', `<input data-slide-filter value="${esc(query.where || '')}">`) : '');
}

export function wireSlideData(el, session, draft, reflect) {
  const source = el.querySelector('[data-slide-data]');
  if (source) source.onchange = () => {
    const key = source.value;
    const query = key.startsWith('dataset:') ? { from: 'dataset', dataset: key.slice(8) } : { from: key };
    let columns;
    try { columns = queryColumns(get(), query); } catch { columns = []; }
    const previous = draft.chart;
    const required = chartFields(previous.type)?.required || [];
    const number = columns.find(c => ['number', 'integer'].includes(c.type));
    const labelOf = value => columns.find(c => c.label === value || c.id === value)?.label;
    const chart = { ...previous };
    for (const field of chartColumnFields(chart.type)) {
      const index = required.indexOf(field);
      const label = labelOf(previous[field]) || (index < 0 ? null : (field === 'y' ? number?.label : null) || (columns[index] || columns[0])?.label);
      if (label) chart[field] = label;
      else delete chart[field];
    }
    if (!chart.value && ['value', 'both'].includes(chart.cell)) delete chart.cell;
    if (!!chart.piLo !== !!chart.piHi) { delete chart.piLo; delete chart.piHi; }
    session.historical = null;
    Object.assign(draft, { query, chart });
    delete draft.groupRowsBy;
    delete draft.columns;
    delete draft.cellNotes;
    reflect('[data-slide-data]');
  };
  const search = el.querySelector('[data-slide-filter]');
  if (search) search.onchange = () => {
    if (search.value.trim()) draft.query.where = search.value.trim();
    else delete draft.query.where;
    reflect('[data-slide-filter]');
  };
}

// Carry the data and axis assignments that both editors can represent. The existing slide retains its query until the builder is saved.
export function slideBuilderCode(state, { query, chart } = {}) {
  const dataset = query?.from === 'dataset' ? queryDataset(state, query.dataset) : null;
  const type = chart?.type;
  const kind = type === 'heat' ? 'grid' : ['pie', 'scatter', 'dot', 'stacked'].includes(type) ? type : 'bar';
  const params = new URLSearchParams({ kind, ...(dataset ? { data: 'dataset:' + dataset.id } : {}) });
  const fields = type === 'heat'
    ? { rows: chart.y, cols: chart.x, parent: chart.yGroup, value: chart.value, cell: chart.cell === 'value' ? 'sum' : chart.cell }
    : { x: chart?.x, y: chart?.y, color: chart?.series };
  for (const [key, value] of Object.entries(fields)) if (value) {
    const column = key === 'cell' ? null : dataset?.columns.find(c => c.id === value);
    params.set('f.' + key, column?.label || value);
  }
  return params;
}
