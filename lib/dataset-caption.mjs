import { lib_query_conditions$parseWhere as parseWhere } from "../boot.mjs";

// Display generated run and sheet names separately from the scientific title. The saved name remains the reference for readers and exports.
const datedRun = /^(?:analysis\s+)?run\s+(\d{4}-\d{2}-\d{2}[a-z]?)$/i;
const recentRun = /^newest Lykos run$/i;
const defaultSheet = /^sheet\s*\d+$/i;

export function datasetCaption(d) {
  const saved = String(d.name || ''), source = String(d.source?.file || ''), sheet = String(d.source?.sheet || '');
  let title = saved, run = '', sourceSheet = '';
  const suffix = /\s+\(([^()]*)\)$/.exec(saved);
  if (suffix) {
    const qualifiers = suffix[1].split(';').map(part => part.trim());
    const kept = [];
    for (const part of qualifiers) {
      const date = datedRun.exec(part)?.[1] || (recentRun.test(part) && /(?:^|[/\\])Results[/\\](\d{4}-\d{2}-\d{2}[a-z]?)(?=[/\\\s(]|$)/i.exec(source)?.[1]);
      if (date) run = date;
      else kept.push(part);
    }
    if (run) title = saved.slice(0, suffix.index) + (kept.length ? ' (' + kept.join('; ') + ')' : '');
  }
  if (source && /\.(?:xlsx|csv|tsv|txt)$/i.test(source)) {
    const base = source.split(/[/\\]/).at(-1).replace(/\.[^.]+$/, '');
    const workbookName = sheet && saved === base + ': ' + sheet;
    if (saved === base || workbookName || defaultSheet.test(saved) && (!sheet || sheet === saved)) {
      const fileTitle = base.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() || base;
      title = workbookName && !defaultSheet.test(sheet) ? sheet : fileTitle;
      sourceSheet = workbookName && !defaultSheet.test(sheet) ? fileTitle : sheet && sheet !== title ? sheet : '';
    }
  }
  return { title: title || saved, run, sourceSheet };
}

// What a dataset's rows are a query over (docs/Datasets_as_queries_2026-11.md, part 1): 'record' (the record and what the engine derives
// from it), 'results' (an analysis run's results), 'history' (the record at a date), 'outside' (data the record cannot hold). A dataset
// without `basis` is an imported or outside table. The Datasets list and Make a figure's Data list group by it. An archived dataset
// (`archived: { at, reason? }`) stands last, under Archived, and is read as before (docs/Datasets_as_queries_2026-11.md, Archived datasets).
export const DATASET_GROUPS = Object.freeze([['project', 'Project tables'], ['results', 'Analysis results'], ['other', 'Other tables'], ['archived', 'Archived']]);
export const isArchivedDataset = d => !!d?.archived;
export const datasetGroup = d => (isArchivedDataset(d) ? 'archived' : d?.basis === 'record' || d?.basis === 'history' ? 'project' : d?.basis === 'results' ? 'results' : 'other');

/** Datasets in their groups, in DATASET_GROUPS order: [{ key, title, items }], empty groups left out. Analysis results: the newest run first. */
export function groupDatasets(list) {
  const runOf = d => datasetCaption(d).run;
  return DATASET_GROUPS.map(([key, title]) => {
    const items = list.filter(d => datasetGroup(d) === key);
    if (key === 'results') items.sort((a, b) => (runOf(b) > runOf(a) ? 1 : runOf(b) < runOf(a) ? -1 : 0));
    return { key, title, items };
  }).filter(g => g.items.length);
}

/** Make a figure's Data list groups a saved results table by its declared run and section (the Datasets list holds data only, 30 Nov 2026). */
export function analysisTableGroup(spec) {
  if (spec?.kind !== 'table' || spec.query?.from !== 'results') return '';
  const run = String(spec.query.run || 'current');
  const label = run === 'current' ? 'Live analysis results' : run === 'registered' ? 'Registered analysis results' : `Run ${run}`;
  let section;
  try { section = parseWhere(spec.query.where).find(c => c.col.toLowerCase() === 'section' && c.op === '=')?.value; }
  catch { /* a malformed saved query keeps its run group and reports its error in the preview */ }
  if (typeof section !== 'string' || !section.trim()) return label;
  const words = section.trim().replace(/-/g, ' ');
  return `${label}, ${words[0].toUpperCase()}${words.slice(1).toLowerCase()}`;
}
