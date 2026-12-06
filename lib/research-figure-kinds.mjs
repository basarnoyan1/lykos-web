// Scientific figures whose source must identify the quantity each renderer consumes.
import { tableModel, buildEstimate } from './results-figure-kinds.mjs';
import { kmEstimate } from './km-js.mjs';

const effect =
  /^(?:effect(?: size| estimate)?|estimate|smcr|smd|log(?: odds ratio| hazard ratio| risk ratio|hr|or|rr)|mean difference|yi)(?:$| \()/i;
const lower = /^(?:(?:95%\s*)?(?:ci|confidence interval)[ ,_-]*)?(?:lo|lower|lcl)(?:$|\b.*(?:ci|limit|bound))|^ci[._]lb$/i;
const upper = /^(?:(?:95%\s*)?(?:ci|confidence interval)[ ,_-]*)?(?:hi|upper|ucl)(?:$|\b.*(?:ci|limit|bound))|^ci[._]ub$/i;
const error = /^(?:se|sei|standard error)(?:$| of (?:the )?(?:effect|estimate))/i;
const pooled = /^pooled (?:effect|estimate|smcr|smd|mean difference)(?:$|\s*\()/i;
const time =
  /^(?:follow[- ]?up(?: time)?|survival time|time to (?:event|death)|time|duration)(?:$|[, (]+(?:days?|weeks?|months?|years?)\b)/i;
const event = /^(?:event(?: observed| indicator| occurred)?|death)(?:$|\s*\(0\s*\/\s*1\))/i;
const person = /^(?:patient|subject|participant)(?:[ _-]?(?:id|identifier|number|code))$/i;
const rob = /^(?:risk of bias[: (]|RoB[: (]|D[1-7](?:$|[:. ]))/i;
const study = /^(?:study|trial|study label|trial label)$/i;
const grouping = /^(?:group|arm|treatment group|study group)$/i;
const role = (key, head, type, accepts, more = {}) => ({ key, head, type, accepts, prefer: () => true, strict: true, ...more });
const named =
  (re, numeric = false) =>
  c =>
    re.test(c.label) && (!numeric || (c.type === 'number' && c.exact !== false));
const categoriesFor = new WeakMap();
function category(column, table) {
  if (
    column.type !== 'text' ||
    study.test(column.label) ||
    person.test(column.label) ||
    /^(?:title|author|doi|pmid|description|notes?)$/i.test(column.label)
  )
    return false;
  let cache = categoriesFor.get(table);
  if (!cache) {
    cache = new Map();
    categoriesFor.set(table, cache);
  }
  if (cache.has(column.id)) return cache.get(column.id);
  const levels = new Set();
  let linked = false;
  for (const row of table.rows) {
    if (row.study) linked = true;
    const value = row.cells[column.id];
    if (value) levels.add(value);
    if (levels.size > 30) break;
  }
  const usable = linked && levels.size > 0 && levels.size <= 30;
  cache.set(column.id, usable);
  return usable;
}
const field = (t, re) => t.columns.find(c => re.test(c.label));
const numerical = (t, re) => t.columns.some(named(re, true));
const pick = (rows, c) => rows.map(r => r.cells[c.id]);
const groups = role(
  'group',
  'Group',
  'text',
  (c, t) => {
    if (!grouping.test(c.label)) return false;
    const levels = new Set();
    for (const row of t.rows) {
      if (row.cells[c.id]) levels.add(row.cells[c.id]);
      if (levels.size > 12) return false;
    }
    return levels.size > 0;
  },
  { none: 'All participants' }
);
const tf = role('time', 'Follow-up time', 'number', named(time, true)),
  ef = role('event', 'Event (1 = event)', 'any', named(event));
const vf = role('value', 'Effect estimate', 'number', named(effect, true));
const blank = v => v == null || /^(?:nr|na|n\/a|not reported)?$/i.test(String(v).trim());
const flag = v =>
  [1, '1', true, 'true', 'yes'].includes(typeof v === 'string' ? v.toLowerCase().trim() : v)
    ? 1
    : [0, '0', false, 'false', 'no'].includes(typeof v === 'string' ? v.toLowerCase().trim() : v)
      ? 0
      : null;
function patients(t) {
  const id = field(t, person),
    ev = field(t, event);
  if (!(t.unit === 'patient' || (t.unit === 'row' && id)) || !ev || ev.exact === false || !numerical(t, time)) return false;
  if (id) {
    const ids = pick(t.rows, id);
    if (ids.some(blank) || new Set(ids).size !== ids.length) return false;
  }
  const times = pick(t.rows, field(t, time)).filter(v => !blank(v));
  if (!times.length || !times.every(v => Number.isFinite(v) && v >= 0)) return false;
  const values = pick(t.rows, ev).filter(v => !blank(v));
  return values.length > 0 && values.every(v => flag(v) !== null);
}
const model = (table, kind, title, head, rows, refs, chart, notes = []) =>
  tableModel({
    title,
    head,
    rows,
    refs,
    kind: 'chart',
    source: table.label,
    notes,
    specChart: { type: kind },
    chart: { type: kind, rows: [], dropped: [], ...chart }
  });
const drawn = m => ({ m, press: m, summary: m.source });
function survival(type, t, rows, ch, C) {
  const T = C(ch.time),
    E = C(ch.event),
    G = C(ch.group);
  if (!T || !E) return { error: 'Select follow-up time and an event indicator.' };
  const data = [],
    refs = [];
  for (const [i, r] of rows.entries()) {
    const time = r.cells[T.id],
      v = r.cells[E.id];
    if (blank(time) || blank(v)) continue;
    if (!(Number.isFinite(time) && time >= 0) || flag(v) === null)
      return { error: 'Follow-up must be nonnegative and event status must be 1/0 or yes/no.' };
    data.push({
      label: 'Participant ' + (i + 1 + (ch.offset || 0)),
      ...(r.study ? { row: data.length } : {}),
      time,
      event: flag(v),
      group: G ? String(r.cells[G.id] || 'Not reported') : 'All'
    });
    refs.push(r.study ? [r.study] : []);
  }
  if (!data.length) return { error: 'No participant has both follow-up and event status.' };
  const title = type === 'km' ? 'Kaplan–Meier survival' : 'Participant follow-up';
  const notes = [
    data.length +
      ' participants, ' +
      data.filter(x => x.event).length +
      ' events; ' +
      (rows.length - data.length) +
      ' rows missing time or event status.'
  ];
  const m = model(
    t,
    type,
    title,
    [
      ['Participant', 'text'],
      [T.label, 'number'],
      ['Event', 'number'],
      ['Group', 'text']
    ],
    data.map(p => [p.label, p.time, p.event, p.group]),
    refs,
    type === 'km'
      ? {
          km: kmEstimate(data),
          groupRows: Object.fromEntries(
            [...new Set(data.map(p => p.group))].map(g => [g, data.filter(p => p.group === g && p.row != null).map(p => p.row)])
          )
        }
      : { patients: data },
    notes
  );
  m.spec.chart.xLabel = T.label;
  if (type === 'km') m.spec.chart.yLabel = 'Survival probability';
  return drawn(m);
}
function funnel(t, rows, ch, C) {
  const V = C(ch.value),
    E = C(ch.se),
    P = C(ch.pooled);
  if (!V || !E || !P) return { error: 'Select an effect estimate, its standard error and the reported pooled estimate.' };
  const values = rows.filter(r => Number.isFinite(r.cells[V.id]) && r.cells[E.id] > 0);
  const centers = new Set(pick(rows, P).filter(Number.isFinite));
  if (centers.size !== 1 || !values.length)
    return { error: 'A funnel needs one shared reported pooled estimate and positive standard errors.' };
  const ref = [...centers][0],
    pts = values.map((r, i) => ({ row: i, label: r.label, x: r.cells[V.id], y: r.cells[E.id] }));
  const m = model(
    t,
    'funnel',
    'Funnel plot',
    [
      ['Study', 'text'],
      [V.label, 'number'],
      [E.label, 'number']
    ],
    pts.map(r => [r.label, r.x, r.y]),
    values.map(r => (r.study ? [r.study] : [])),
    { rows: pts, mu: ref },
    [
      'Reported pooled estimate: ' +
        ref +
        '. ' +
        (rows.length - values.length) +
        ' rows without an effect and positive standard error.'
    ]
  );
  m.spec.chart.xLabel = V.label;
  return drawn(m);
}
function bias(type, t, rows) {
  const domains = t.columns.filter(named(rob)),
    label = field(t, study);
  if (!label || !domains.length) return { error: 'The source needs studies and risk-of-bias judgements.' };
  const names = rows.map(r => r.cells[label.id]);
  if (names.some(blank) || names.length !== new Set(names).size) return { error: 'Choose one appraisal row per study.' };
  const ds = domains.map(c => ({
    id: c.id,
    label: c.label.replace(/^Risk of bias:\s*/i, ''),
    short: c.label.replace(/^Risk of bias:\s*/i, ''),
    overall: /overall/i.test(c.label),
    linkDomain: c.robDomain || ''
  }));
  const pts = rows.map((r, i) => ({
    row: i,
    label: names[i],
    values: Object.fromEntries(domains.map(c => [c.id, r.cells[c.id] || '']))
  }));
  const m = model(
    t,
    type,
    type === 'traffic-light' ? 'Risk of bias by study' : 'Risk of bias by domain',
    [['Study', 'text'], ...domains.map(c => [c.label, 'text'])],
    rows.map((r, i) => [names[i], ...domains.map(c => r.cells[c.id])]),
    rows.map(r => (r.study ? [r.study] : [])),
    { rows: pts, domains: ds }
  );
  return drawn(m);
}
function evidence(t, rows, ch, C) {
  const R = C(ch.rows),
    K = C(ch.cols);
  if (!R || !K || R.id === K.id) return { error: 'Choose two different study characteristics.' };
  const grouped = new Map(),
    xs = new Set(),
    ys = new Set(),
    ids = new Set();
  const levels = v =>
    String(v || 'Not reported')
      .split(/\s*;\s*/)
      .filter(Boolean);
  for (const r of rows)
    if (r.study)
      for (const y of levels(r.cells[R.id]))
        for (const x of levels(r.cells[K.id])) {
          ids.add(r.study);
          xs.add(x);
          ys.add(y);
          if (!grouped.has(y)) grouped.set(y, new Map());
          const bins = grouped.get(y);
          if (!bins.has(x)) bins.set(x, new Set());
          bins.get(x).add(r.study);
        }
  if (!ids.size || xs.size > 30 || ys.size > 30)
    return { error: 'Choose fields with at most 30 reported levels and linked studies.' };
  const cols = [...xs].sort(),
    labels = [...ys].sort(),
    cells = labels.map(y =>
      cols.map(x => {
        const paperIds = [...(grouped.get(y).get(x) || [])];
        return { count: paperIds.length, paperIds };
      })
    );
  const map = { rows: labels, cols, cells, total: ids.size, rowField: { label: R.label }, colField: { label: K.label } };
  const names = new Map(rows.map(r => [r.study, r.label]));
  const list = [...ids],
    m = model(
      t,
      'evidence-map',
      R.label + ' by ' + K.label,
      [['Study', 'text']],
      list.map(id => [names.get(id)]),
      list.map(id => [id]),
      { map }
    );
  const numbers = labels.flatMap((y, i) => cols.map((x, j) => [y, x, cells[i][j].count]));
  m.columns = [R.label, K.label, 'Studies'].map((label, i) => ({ label, i, type: i === 2 ? 'number' : 'text' }));
  m.groups = [
    { label: '', rows: numbers, refs: cells.flatMap(row => row.map(c => c.paperIds)), cells: numbers.map(r => r.map(String)) }
  ];
  return drawn(m);
}
const PAGE_ROWS = 100;
const page = {
  key: 'page',
  head: 'Page',
  choicesOf: table =>
    Array.from({ length: Math.max(1, Math.ceil(table.rows.length / PAGE_ROWS)) }, (_, i) => [
      String(i + 1),
      i * PAGE_ROWS + 1 + '–' + Math.min((i + 1) * PAGE_ROWS, table.rows.length)
    ])
};
function paged(build) {
  return (table, rows, choice, C) => {
    const offset = Math.max(0, Number(choice.page || 1) - 1) * PAGE_ROWS;
    if (offset >= rows.length) return { error: 'This page has no rows under the current filters. Choose an earlier page.' };
    const result = build(table, rows.slice(offset, offset + PAGE_ROWS), { ...choice, offset }, C);
    if (result.m && rows.length > PAGE_ROWS)
      result.m.notes.push(
        'Rows ' + (offset + 1) + '–' + Math.min(rows.length, offset + PAGE_ROWS) + ' of ' + rows.length + ' after filters.'
      );
    return result;
  };
}
const forest = {
  id: 'forest',
  label: 'Forest plot',
  file: 'figure',
  fields: [
    vf,
    role('lo', 'Lower limit', 'number', named(lower, true)),
    role('hi', 'Upper limit', 'number', named(upper, true)),
    { key: 'group', head: 'Group', type: 'text', none: 'None' },
    {
      key: 'axis',
      head: 'Axis',
      choices: [
        ['linear', 'Linear, line at 0'],
        ['log', 'Log, line at 1']
      ]
    }
  ],
  available: t => numerical(t, effect) && numerical(t, lower) && numerical(t, upper),
  build: paged(buildEstimate)
};
export const researchKinds = [
  forest,
  {
    id: 'funnel',
    label: 'Funnel plot',
    file: 'figure',
    fields: [
      vf,
      role('se', 'Standard error', 'number', named(error, true)),
      role('pooled', 'Pooled estimate', 'number', named(pooled, true))
    ],
    available: t => numerical(t, effect) && numerical(t, error) && numerical(t, pooled),
    build: funnel
  },
  ...[
    ['km', 'Kaplan–Meier curve'],
    ['swimmer', 'Swimmer plot']
  ].map(([id, label]) => ({
    id,
    label,
    file: 'figure',
    fields: [tf, ef, groups],
    available: patients,
    build: (...args) => survival(id, ...args)
  })),
  ...[
    ['traffic-light', 'Risk of bias by study'],
    ['rob-summary', 'Risk of bias by domain']
  ].map(([id, label]) => ({
    id,
    label,
    file: 'figure',
    fields: [],
    available: t => !!field(t, study) && t.columns.some(c => rob.test(c.label) && c.type === 'text'),
    build: (...args) => bias(id, ...args)
  })),
  {
    id: 'evidence-map',
    label: 'Evidence map',
    file: 'figure',
    fields: ['rows', 'cols'].map(k => role(k, k === 'rows' ? 'Rows' : 'Columns', 'text', category)),
    available: t => t.columns.filter(c => category(c, t)).length >= 2,
    build: evidence
  }
];

for (const kind of researchKinds.filter(k => ['forest', 'swimmer', 'traffic-light'].includes(k.id))) {
  kind.fields = [...kind.fields, page];
  if (kind.id !== 'forest') kind.build = paged(kind.build);
}
