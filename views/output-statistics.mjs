// Use the native analysis form so its method-specific inputs, checks, plots,
// replay data and kept results stay identical at both entry points.
import { store$get as get, store$onProjectClose as onProjectClose } from "../boot.mjs";
import { analysisSources } from '../lib/dataset-analysis-core.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_datasets_state$newDatasetId as newDatasetId } from "../boot.mjs";
import { snapshotDataset } from '../lib/snapshot-datasets.mjs';
import { ADVANCED_METHODS } from '../lib/advanced-primary.mjs';
import { renderAnalyse } from './dataset-analysis.mjs';

const converted = new WeakMap();
const analysisTable = t => { if (!converted.has(t)) converted.set(t, snapshotDataset(t, newDatasetId())); return converted.get(t); };

const choices = new WeakMap();
let dataset = '';
onProjectClose(() => { dataset = ''; });
export function renderStatistics(host, ctx, table = null) {
  const sources = analysisSources(get());
  if (table) { const d = analysisTable(table); const at = sources.findIndex(s => s.id === d.id); if (at >= 0) sources.splice(at, 1); sources.unshift(d); }
  const selected = table ? choices.get(table) || analysisTable(table).id : dataset;
  const d = sources.find(x => x.id === selected) || sources[0];
  if (!d) {
    host.innerHTML = uiBar({ kind: 'head', label: 'Analysis data', lead: { title: 'Choose a dataset or add patient data' },
      actions: [{ id: 'out-stat-datasets', label: 'Open datasets' }] });
    host.querySelector('#out-stat-datasets').onclick = () => ctx.go('datasets');
    return;
  }
  const sourceField = formField('Data source', `<select data-form-key="stat-source" data-stat-source>${sources.map(s => `<option value="${esc(s.id)}"${s.id === d.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`);
  renderAnalyse(host, d, {
    sourceField, advancedMethods: ADVANCED_METHODS,
    onSource(id) { if (table) choices.set(table,id); else dataset = id; renderStatistics(host,ctx,table); },
    async onAdvanced(kind) {
      const advanced = await import('./advanced-analysis.mjs');
      if (!host.isConnected) return;
      advanced.selectSource(d.id,kind,d.transient ? d : null);
      ctx.go('advancedAnalysis');
    }
  });
}
