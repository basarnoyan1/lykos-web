// Components of one measurement in an extraction template. Imported outcome columns can keep
// their entry and arm in their value keys even when the column has no group metadata.
const pointNames = { baseline: 'Baseline', end: 'End', change: 'Change' };
const statNames = { ci: '95% CI', iqr: 'IQR', range: 'range' };
const descriptors = { rater: 'Rater', direction: 'Direction', baseline_timing: 'Baseline timing', dispersion: 'Dispersion as reported', source: 'Where reported' };

export function fieldProperty(column) {
  const id = String(column.id || ''), at = id.indexOf('.out_');
  const key = at < 0 ? '' : id.slice(at + 5);
  if (key) {
    const bounds = /^(baseline|end|change)_(ci|iqr|range)_(low|high)$/.exec(key);
    if (bounds) return { name: `${pointNames[bounds[1]]} ${statNames[bounds[2]]}`, part: bounds[3] === 'low' ? 'Lower limit' : 'Upper limit', pair: true, outcome: true };
    if (key === 'time_value' || key === 'time_unit') return { name: 'Time point', part: key === 'time_value' ? 'Value' : 'Unit', pair: true, outcome: true };
    if (key === 'responders_k' || key === 'responders_n') return { name: 'Responders', part: key === 'responders_k' ? 'Count' : 'Denominator', pair: true, outcome: true };
    if (key.endsWith('_code') && descriptors[key.slice(0, -5)]) return { name: 'Outcome coding', part: descriptors[key.slice(0, -5)], outcome: true };
  }
  const text = String(column.label || '').trim();
  const coded = /^(.+?)\s*\(coded\)$/i.exec(text);
  if (coded) return { name: coded[1], part: 'Coded' };
  const measure = /^(.+?),\s*(lower|upper|value|mean|median|SD|SE|minimum|maximum|percent|percentage|count|denominator|unit)(?: (?:limit|bound))?(?:\s*\(([^)]+)\))?$/i.exec(text);
  if (measure) {
    const [, name, property, units] = measure, paired = /^(lower|upper)$/i.test(property);
    let part = property.charAt(0).toUpperCase() + property.slice(1);
    if (paired) part += ' limit';
    if (units) part += ` (${units})`;
    return { name, part, pair: paired, ...(paired && units ? { units } : {}) };
  }
  const statistic = /^(.+) statistic$/i.exec(text);
  return statistic ? { name: statistic[1], part: 'Statistic' } : null;
}
