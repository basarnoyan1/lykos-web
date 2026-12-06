// The presentation stores a source key. Resolve it against the open project when the block is shown.
import { store$get as get } from "../boot.mjs";
import { fitPart, readyProjectOutput } from '../lib/output-sources-ready.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { appItems, drawApp } from '../lib/app-items.mjs';
import { currentSpec, builtinOutputs, savedOutputEntries, outputTitle } from '../lib/output-spec.mjs';
import { queriesOf } from '../lib/project-query.mjs';
import { labels } from '../lib/package-state.mjs';
import { plainText as packageText } from '../lib/package.mjs';
import { lib_workflow$researchType as researchType } from "../boot.mjs";
import { lib_research_types$questionFrameOf as questionFrameOf } from "../boot.mjs";
import { journalContext, styleLabel } from '../lib/journal-context.mjs';
import { presentationTableState } from './presentation-editor.mjs';
import { hasPresentationContent } from '../lib/submission-presentation.mjs';
import { appFigureDownloadItems, fileDownloadItems, importedFigureDownloadItems, outputDownloadItems, tableDownloadItem } from './output-downloads.mjs';
import { mountRows, mountPicture, mountOutputChart } from './presentation-content.mjs';

const settings = [
  { key: 'settings:protocol', kind: 'settings', title: 'Research question' },
  { key: 'settings:journal', kind: 'settings', title: 'Journal and citation settings' },
];

export function presentationSources(s, blocks = null) {
  const refs = blocks && new Map();
  if (refs) for (const block of blocks) {
    for (const ref of [block, ...(Array.isArray(block.matches) ? block.matches : [])]) {
      const { sourceKey, sourceTitle } = ref || {};
      if (sourceKey && (!refs.has(sourceKey) || sourceTitle)) refs.set(sourceKey, { title: sourceTitle, kind: block.kind });
    }
  }
  const wanted = key => !refs || refs.has(key);
  const appRefs = refs && [...refs].filter(([key]) => key.startsWith('app:'));
  const pkg = s.package, numbers = pkg ? labels(pkg) : new Map();
  const items = Object.values(pkg?.items || {}).filter(it => ['table', 'figure'].includes(it.kind) && wanted('package:' + it.id)).map(it => {
    const number = numbers.get(it.id), title = packageText(it.title, id => numbers.get(id));
    return { key: 'package:' + it.id, kind: it.kind, title: [number, title !== number && title].filter(Boolean).join(', ') || it.id };
  });
  const includeBuiltins = !refs || [...refs.keys()].some(key => key.startsWith('output:builtin:'));
  const outputs = [...savedOutputEntries(s), ...(includeBuiltins ? builtinOutputs(s) : [])].flatMap(o => {
    const spec = wanted('output:' + o.id) && currentSpec(o);
    return spec ? [{ key: 'output:' + o.id, kind: spec.kind === 'table' ? 'table' : 'figure', title: outputTitle(o) }] : [];
  });
  // Stored app captions let the reader list the deck's links without computing unrelated figures.
  const app = appRefs?.every(([, source]) => source.title) ? appRefs.map(([key, source]) => ({ key, ...source }))
    : appItems(s).filter(it => wanted('app:' + it.key)).map(it => ({ key: 'app:' + it.key, kind: it.kind, title: it.title }));
  const datasets = (s.datasets || []).filter(d => wanted('dataset:' + d.id)).map(d => ({ key: 'dataset:' + d.id, kind: 'dataset', title: d.name || d.id }));
  return [...items, ...outputs, ...app, ...datasets, ...settings];
}

function notes(host, lines) {
  const list = (lines || []).filter(Boolean);
  if (list.length) host.insertAdjacentHTML('beforeend', '<ul class="out-notes">' + list.map(line => '<li>' + esc(line) + '</li>').join('') + '</ul>');
}

function protocolRows(s) {
  const type = researchType(s), p = s.protocol || {}, q = p.pico || {};
  const question = typeof p.question === 'string' && p.question.trim() || p.title;
  return [['Research type', type.label], ['Question', question], ['Protocol title', p.title !== question && p.title], ...questionFrameOf(type.id).map(f =>
    [f.label, q[f.id] || (f.id === 'design' && q.designs) || ''])].filter(([, value]) => value);
}

function journalRows(s) {
  const j = journalContext(s);
  return [['Target journal', j.journal || 'Not set'], ['Reference style', styleLabel(j.referenceStyle)],
    ['Citations', j.citationStyle === 'author-year' ? 'Author–year' : 'Numbered']];
}

function projectOutputSpec(s, id) {
  return currentSpec((id.startsWith('builtin:') ? builtinOutputs(s) : savedOutputEntries(s)).find(o => o.id === id));
}

function drawingKey(s, key) {
  if (key?.startsWith('package:')) {
    const source = s.package?.items?.[key.slice(8)]?.source;
    key = source?.apps?.length === 1 ? source.apps[0] : source?.apps?.length ? '' : source?.app;
  }
  return key;
}

export function presentationSourceSpec(s, key) {
  key = drawingKey(s, key);
  return key?.startsWith('output:') ? projectOutputSpec(s, key.slice(7)) : null;
}

const isPrisma = key => ['app:prisma', 'prisma', 'output:builtin:prisma'].includes(key);
export const figureSourceKeys = block => [...new Set([block.sourceKey, ...(Array.isArray(block.matches) ? block.matches : []).map(m => m?.sourceKey)]
  .filter(key => typeof key === 'string' && key))];

async function prisma(host, s, title, original) {
  const { mountPrismaSlide } = await import('./presentation-prisma.mjs');
  await (await import('../lib/flow-analysed.mjs')).flowReady(s);
  return host.isConnected && mountPrismaSlide(host, s, title, original);
}

export function presentationDownloadItems(s, block, title, report) {
  if (!['figure', 'table', 'dataset'].includes(block.kind)) return [];
  if (block.kind === 'dataset') {
    const d = (s.datasets || []).find(d => 'dataset:' + d.id === block.sourceKey);
    return d ? [tableDownloadItem(title, () => [d.columns.map(c => c.label), ...d.rows.map(r => d.columns.map(c => r[c.id]))], report)] : [];
  }
  const imported = hasPresentationContent(block);
  if (imported && block.kind === 'table' && !block.outputSpec) return [tableDownloadItem(title, () => [block.columns, ...block.rows], report)];
  const candidates = block.kind === 'figure' ? figureSourceKeys(block) : [block.sourceKey];
  const keyOfFigure = candidates.map(key => drawingKey(s, key)).find(key => isPrisma(key) || (key?.startsWith('output:') && presentationSourceSpec(s, key)?.kind === 'chart'));
  const spec = block.outputSpec || presentationSourceSpec(s, keyOfFigure || block.sourceKey);
  const original = block.kind === 'figure' ? importedFigureDownloadItems(block.image, title, report) : [];
  if (spec) {
    const state = block.outputSpec && Array.isArray(block.columns) ? presentationTableState(s, block) : s;
    const items = outputDownloadItems(state, spec, report, title);
    return original.length ? [...items, '-', { label: 'Imported figure', submenu: original }] : items;
  }
  if (isPrisma(keyOfFigure)) {
    const items = appFigureDownloadItems(s, 'prisma', title, report);
    return original.length ? [...items, '-', { label: 'Imported figure', submenu: original }] : items;
  }
  if (original.length) return original;
  const key = block.sourceKey || '';
  if (block.kind === 'figure' && key.startsWith('app:')) return appFigureDownloadItems(s, key.slice(4), title, report);
  if (!key.startsWith('package:')) return [];
  const item = s.package?.items?.[key.slice(8)], source = item?.source || {};
  const apps = source.apps?.length ? source.apps : source.app ? [source.app] : [];
  if (item?.kind === 'figure' && apps.length) {
    const parts = apps.map((key, i) => {
      const name = apps.length > 1 ? `${title} - ${i + 1}` : title;
      const output = presentationSourceSpec(s, key);
      return output ? outputDownloadItems(s, output, report, name) : appFigureDownloadItems(s, key, name, report, item);
    });
    return parts.length === 1 ? parts[0] : parts.map((submenu, i) => ({ label: `Panel ${i + 1}`, submenu }));
  }
  const path = source.path || (source.held && '.lykos/package/' + source.held);
  return path ? fileDownloadItems({ [path.split('.').at(-1).toLowerCase()]: path }, report) : [];
}

async function outputModel(s, id, folder, active) {
  return modelForSpec(s, projectOutputSpec(s, id), folder, active);
}

// Start the deck's fit once, while its opening slide is on screen. The worker caches
// all parts of the same fit. Historical outputs prepare their own snapshot when opened.
export async function preparePresentationFit(s, blocks) {
  if (!s.synthesis?.change) return;
  const outputs = new Map(savedOutputEntries(s).map(o => ['output:' + o.id, currentSpec(o)]));
  for (const block of blocks) {
    if (block.kind === 'table' && hasPresentationContent(block) && !block.outputSpec) continue;
    const specs = block.outputSpec ? [block.outputSpec] : figureSourceKeys(block).map(key => outputs.get(drawingKey(s, key)));
    for (const spec of specs) {
      const queries = queriesOf(spec?.query);
      const part = !queries.some(q => q.at != null && q.at !== '') && queries.map(fitPart).find(Boolean);
      if (part) {
        const { changeReady } = await import('../lib/change-run.mjs');
        return changeReady(s, part, { workerOnly: true });
      }
    }
  }
}

async function modelForSpec(s, spec, folder, active = () => true) {
  if (!spec) return null;
  const ready = await readyProjectOutput(s, spec, { folder, active, workerOnly: true });
  if (!ready) return null;
  const { renderLinkedOutput } = await import('../lib/output-render.mjs');
  return active() ? { model: renderLinkedOutput(ready.s, ready.spec, ready.s.papers || []), state: ready.s } : null;
}

function outputRows(model) {
  let columns = model.columns.map(c => [c.headingGroup, c.label].filter(Boolean).join(', '));
  let rows = model.groups[0]?.cells || [], refs = model.groups[0]?.refs || [], keys = model.groups[0]?.keys || null;
  if (model.grouped) {
    columns = [model.spec.groupRowsBy || 'Group', ...columns];
    rows = model.groups.flatMap(g => g.cells.map(cells => [g.label, ...cells]));
    refs = model.groups.flatMap(g => g.cells.map((_, i) => g.refs?.[i] || []));
    keys = model.groups[0]?.keys ? model.groups.flatMap(g => g.cells.map((_, i) => g.keys?.[i] || null)) : null;
  }
  return { columns, rows, refs, keys };
}

async function output(host, s, id, folder) {
  const rendered = await outputModel(s, id, folder, () => host.isConnected);
  if (!rendered) return false;
  if (!host.isConnected) return true;
  mountModel(host, rendered);
  return true;
}

function mountModel(host, { model, state }, original) {
  if (model.spec.kind === 'chart') mountOutputChart(host, model, state, { original });
  else {
    const { columns, rows, refs, keys } = outputRows(model);
    mountRows(host, model.spec.title, columns, rows, undefined, undefined, { refs, keys, node: model.spec.id ? `output:${model.spec.id}` : '', from: model.spec.query?.from || '' });
  }
  notes(host, model.notes);
}

export async function mountEditedPresentationOutput(host, block, original) {
  const current = get();
  const state = Array.isArray(block.columns) ? presentationTableState(current, block) : current;
  const spec = { ...block.outputSpec, title: block.title?.trim() || block.outputSpec.title };
  const rendered = await modelForSpec(state, spec, activeFolder(), () => host.isConnected);
  if (host.isConnected && rendered) mountModel(host, rendered, original);
}

async function appDrawing(host, s, key, item = null) {
  if (isPrisma(key) && await prisma(host, s, 'PRISMA flow diagram')) return;
  if (!host.isConnected) return;
  const drawing = await drawApp(s, key, { item, medium: 'screen' });
  if (!host.isConnected) return;
  if (drawing.error) throw Error(drawing.error);
  if (drawing.kind === 'table') {
    const [columns, ...rows] = drawing.rows;
    mountRows(host, drawing.title, columns, rows);
  } else {
    let svg = drawing.svg;
    if (!svg && drawing.slot) {
      const [{ analysisOf }, { figureFor }] = await Promise.all([import('../lib/outcomes.mjs'), import('../lib/figures.mjs')]);
      svg = await figureFor(analysisOf(s, drawing.slot), 'svg');
    }
    if (!svg) throw Error('The figure is unavailable in this project.');
    if (host.isConnected) mountPicture(host, drawing.title, { svg }, s);
  }
  notes(host, drawing.notes);
}

async function packaged(host, s, item, folder) {
  const source = item.source || {}, numbers = labels(s.package), labelOf = id => numbers.get(id);
  const title = packageText(item.title, labelOf) || labelOf(item.id) || item.id;
  const drawingKeys = source.apps?.length ? source.apps : source.app ? [source.app] : [];
  if (item.kind === 'figure' && drawingKeys.length) {
    // The same saved output gets its full query result and mark details when used through its package item.
    for (const key of drawingKeys) {
      const panel = document.createElement('div'); host.append(panel);
      if (key.startsWith('output:')) {
        if (!await output(panel, s, key.slice(7), folder)) throw Error('The packaged output is no longer available.');
      } else await appDrawing(panel, s, key, item);
    }
  } else {
    const { loadSources } = await import('../lib/package-sources.mjs');
    // Supply the published selection and footnote marks through the same reader the submission build uses.
    const result = (await loadSources(folder, [item], { state: s, app: async (src, it) => {
      let drawing;
      if (src.app.startsWith('output:')) {
        const rendered = await outputModel(s, src.app.slice(7), folder);
        if (!rendered) return { error: 'The packaged output is no longer available.' };
        const { columns, rows } = outputRows(rendered.model);
        drawing = { rows: [columns, ...rows], notes: rendered.model.notes };
      } else drawing = await drawApp(s, src.app, { item: it });
      if (!drawing.rows) return { error: drawing.error || 'This source has no table.' };
      return { grid: drawing.grid || { rows: drawing.rows.map(r => ({ cells: r.map(value => ({ text: String(value ?? '') })) })) }, notes: drawing.notes };
    } })).get(item.id);
    if (!host.isConnected) return;
    if (!result || result.error) throw Error(result?.error || 'The source file is unavailable.');
    if (result.grid) {
      const cells = result.grid.rows.map(row => row.cells);
      const columns = (cells[0] || []).map(c => c.text || '');
      // A continued study or arm keeps its identity if its rows are later filtered or paged apart.
      let previous = [];
      const rows = cells.slice(1).map(row => {
        const values = row.map((c, i) => c.merged === 'up' ? previous[i] ?? '' : c.text ?? '');
        previous = values; return values;
      });
      mountRows(host, title, columns, rows);
      notes(host, result.notes);
    } else for (const image of result.images || [result.image]) {
      const panel = document.createElement('div'); host.append(panel);
      await mountPicture(panel, title, image, s);
    }
  }
  notes(host, [item.legend, ...(item.notes || [])].map(t => packageText(t, labelOf)));
}

/** A linked live drawing paired with the imported print copy of the same figure. */
export async function mountExtractedFigure(host, key, title, original) {
  const s = get(), binding = drawingKey(s, key);
  try {
    if (isPrisma(binding)) return await prisma(host, s, title, original);
    if (!binding?.startsWith('output:')) return false;
    const rendered = await outputModel(s, binding.slice('output:'.length), activeFolder(), () => host.isConnected);
    if (!rendered || rendered.model.spec.kind !== 'chart' || !rendered.model.result.rows.length || !host.isConnected) return false;
    mountOutputChart(host, rendered.model, rendered.state, { original });
    return true;
  } catch {
    return false;
  }
}

/** Rendering a new child on each mount keeps a late file read from replacing a newer block. */
export async function mountPresentationSource(host, key) {
  const body = document.createElement('div'); body.className = 'presentation-source';
  host.replaceChildren(body);
  const s = get(), folder = activeFolder(), [kind, ...rest] = String(key || '').split(':'), id = rest.join(':');
  try {
    if (kind === 'dataset') {
      const dataset = (s.datasets || []).find(d => d.id === id);
      if (dataset) return mountRows(body, dataset.name, dataset.columns.map(c => c.label), dataset.rows,
        row => dataset.columns.map(c => row[c.id] ?? ''));
    } else if (kind === 'settings' && settings.some(it => it.key === key)) {
      return mountRows(body, settings.find(it => it.key === key).title, ['Setting', 'Value'], id === 'protocol' ? protocolRows(s) : journalRows(s));
    } else if (isPrisma(key)) return await appDrawing(body, s, 'prisma');
    else if (kind === 'output' && await output(body, s, id, folder)) return;
    else if (kind === 'package' && s.package?.items?.[id]) return await packaged(body, s, s.package.items[id], folder);
    else if (kind === 'app') return await appDrawing(body, s, id);
    else if (kind === 'explore') {
      // a question of Syntheses › Explore, answered on the current run's rows with Explore's own tables and forest
      const { mountExploreSource } = await import('./presentation-explore.mjs');
      if (await mountExploreSource(body, s, key)) return;
    }
    body.textContent = 'This linked source is no longer available in the project.';
  } catch (err) {
    body.dataset.presentationError = '';
    body.textContent = 'Could not display the linked source. ' + (err?.message || String(err));
  }
}
