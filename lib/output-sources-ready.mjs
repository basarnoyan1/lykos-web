// Prepare the data needed for a saved output before a document draws it.
import { store$get as get, store$need as need, store$sectionLoaded as sectionLoaded } from "../boot.mjs";
import { queriesOf } from './project-query.mjs';

// A current results query reads the fitted synthesis table, including when it is a join.
export function fitPart(q) {
  if (q.from === 'effects') return 'effects';
  if (q.from === 'syntheses' || (q.from === 'results' && (!q.run || q.run === 'current'))) return 'table';
}

export async function readyProjectOutput(s, spec, { folder, active = () => true, workerOnly = false } = {}) {
  const { renderReady } = await import('./output-render.mjs');
  if (!active()) return null;
  const ready = await renderReady(s, spec, { folder });
  if (!active()) return null;
  const queries = queriesOf(ready.spec.query);
  // A cited run may still be on disk when its figure is first shown.
  if (ready.s === get() && !sectionLoaded('analysisRuns')
    && queries.some(q => q.from === 'results' && q.run && q.run !== 'current')) await need('analysisRuns');
  if (ready.s.synthesis?.change && active()) {
    const parts = new Set(queries.map(fitPart).filter(Boolean));
    if (parts.size || queries.some(q => ['results', 'changes'].includes(q.from))) {
      const { changeReady, changeInputsInParts } = await import('./change-run.mjs');
      await changeInputsInParts(ready.s);
      for (const part of parts) {
        if (!active()) return null;
        if (!await changeReady(ready.s, part, { workerOnly })) throw Error('The background analysis could not finish. Reopen the output to try again.');
      }
    }
  }
  return active() ? ready : null;
}
