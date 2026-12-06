import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { chartFields } from '../lib/output-spec.mjs';
import { addonChart } from '../lib/addons.mjs';

const option = (value, label, selected) => `<option value="${esc(value)}"${selected ? ' selected' : ''}>${esc(label)}</option>`;
const input = (key, value) => `<input data-field="chart.${key}" value="${esc(value ?? '')}">`;
const label = key => key.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/^./, char => char.toUpperCase());
const CHART_LABEL = { x: 'X', y: 'Y', lo: 'Lower interval', hi: 'Upper interval', ref: 'Reference line', pooled: 'Pooled row', interval: 'Interval row', weight: 'Weight', page: 'Rows per page', log: 'Log scale', footer: 'Source and notes', widthIn: 'Width (inches)', heightIn: 'Maximum height (inches)', xMin: 'X minimum', xMax: 'X maximum', yMin: 'Y minimum', yMax: 'Y maximum', intervalInline: 'Inline prediction interval', xLabel: 'X label', yLabel: 'Y label', groupOrder: 'Group order', axisTitle: 'Show axis title', yGroup: 'Row group', yGroupLabel: 'Row group label', valueWhere: 'Sum values where', kNoun: 'Count label', nNoun: 'Value label', scaleLabel: 'Scale label', xOrder: 'Column order', piLo: 'Lower prediction limit', piHi: 'Upper prediction limit', band: 'Row divider', text: 'Extra text column', tint: 'Shade pooled rows' };
const CHART_CHOICES = { sort: ['none', 'label', '-label', 'value', '-value'], ramp: ['blue'], cell: ['count', 'value', 'both'] };
const BOOL = ['log', 'footer', 'axisTitle', 'intervalInline', 'totals', 'tint'];
const COLS = ['x', 'y', 'series', 'value', 'lo', 'hi', 'pooled', 'weight', 'interval', 'yGroup', 'band', 'text', 'piLo', 'piHi'];

export function chartColumnFields(type) {
  const addon = addonChart(type);
  return addon ? [...addon.fields.required, ...addon.fields.optional] : COLS;
}

export function chartForm(chart, select) {
  const schema = chartFields(chart.type);
  if (!schema) return '';
  const addon = addonChart(chart.type);
  const columnFields = chartColumnFields(chart.type);
  return [...schema.required, ...schema.optional, 'widthIn', 'heightIn', 'footer'].map(key => {
    const title = addon?.labels?.[key] || CHART_LABEL[key] || label(key), value = chart[key], choices = CHART_CHOICES[key];
    if (columnFields.includes(key)) return formField(title, select(`chart.${key}`, value, !schema.required.includes(key)));
    if (BOOL.includes(key) || choices) {
      const items = choices || ['true', 'false'];
      return formField(title, `<select data-field="chart.${key}"${choices ? '' : ' data-boolean'}>${option('', 'Default')}${items.map(v => option(v, choices ? v : v === 'true' ? 'Yes' : 'No', v === String(value))).join('')}</select>`);
    }
    return formField(title, input(key, value));
  }).join('');
}

export function changeChartType(d, type) {
  const schema = chartFields(type);
  const keys = new Set([...(schema?.required || []), ...(schema?.optional || []), 'footer', 'widthIn', 'heightIn']);
  if (!['bar', 'dot', 'forest'].includes(type)) delete d.groupRowsBy;
  d.chart = { ...Object.fromEntries(Object.entries(d.chart || {}).filter(([k]) => keys.has(k))), type };
}

