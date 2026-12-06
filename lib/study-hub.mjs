// What a study holds, read for its panel (plan §2, "A study in Details"): its extracted values by group, its risk-of-bias judgements, its
// files and where it is used. Pure over the state; the panel draws each part only when it is opened (lib/study.mjs).
export { studyValues, studyRob, spokenLabel } from './study-evidence-rows.mjs';
import { lib_outcomes$shownOutcomes as shownOutcomes, lib_outcomes$timepointsOf as timepointsOf, lib_outcomes$slotId as slotId, lib_outcomes$analysisOf as analysisOf, lib_outcomes$PRIMARY as PRIMARY } from "../boot.mjs";
import { currentSpec } from './output-spec.mjs';
import { renderOutput } from './output-render.mjs';

/** The analyses with a result, and those that pooled this study (a proportion records its cells, a pooled effect its studies' labels). */
export function analysesOf(st, p) {
  const results = shownOutcomes(st).flatMap(o => timepointsOf(st, o.id).map(t => ({ o, a: analysisOf(st, slotId(o.id, t.id)) }))).filter(r => r.a);
  const label = String(p.label || '');
  const uses = ({ a: r }) => (Array.isArray(r.sources) && r.sources.length ? r.sources.some(k => String(k).startsWith(`${p.id}:`))
    : !!label && (r.labels || []).some(l => l === label || String(l).startsWith(`${label} · `) || String(l).startsWith(`${label}, `)));   // lint-allow-dot: reads labels saved before 2026-10-20
  return { results, used: results.filter(uses) };
}

/** The study's files: its PDF, and the other reports of its trial (the main report's linked reports: Papers/Companions) with theirs. */
export function studyFiles(st, p) {
  const key = x => x.reportOf || x.id, trial = key(p);
  const file = x => ({ id: x.id, label: x.label || x.title || x.id, rel: x.pdfRel || '', pdf: Boolean(x.pdf || x.pdfRel || x.pdfRetrieval?.status === 'preview') });
  const others = (st.papers || []).filter(x => x.id !== p.id && key(x) === trial && (x.id !== trial || p.reportOf));
  return { own: file(p), companions: others.map(file) };
}

/** The saved tables and figures whose rows or points draw on the study: [{ id, title, kind }], in the order they are kept. */
export function outputsOf(st, p) {
  const out = [];
  for (const o of st.outputs || []) {
    const spec = currentSpec(o);
    if (!spec?.query) continue;
    let m; try { m = renderOutput(st, spec); } catch { continue; }
    const refs = (m.groups || []).flatMap(g => g.refs || []).flat(2);
    if (refs.some(r => r === p.id || r?.paperId === p.id || r?.id === p.id)) out.push({ id: o.id, title: spec.title || o.id, kind: spec.kind === 'chart' ? 'figure' : 'table' });
  }
  return out;
}

/**
 * Resolves when the change syntheses the saved outputs read (the `syntheses` and `effects` sources) are made off the page's thread
 * (lib/change-run.mjs), so drawing "Where it is used" fits nothing on it: on Sham, fitting them here held the page for 40 s (17 Nov 2026).
 */
export async function usesReady(st) {
  const parts = new Set();
  for (const o of st.outputs || []) {
    const from = currentSpec(o)?.query?.from;
    if (from === 'syntheses') parts.add('table'); else if (from === 'effects') parts.add('effects');
  }
  if (!parts.size) return;
  const run = await import('./change-run.mjs');
  for (const part of parts) await run.changeReady(st, part);
}

/** Where the study is used: the analyses that pooled it and the tables and figures that draw on it (after usesReady, on the page). */
export function studyUses(st, p) {
  const { results, used } = analysesOf(st, p);
  return { analyses: [...new Map(used.map(({ o }) => [o.id, { id: o.id, name: o.name, item: o.id === PRIMARY ? 'pairwise' : `pairwise:${o.id}` }])).values()], of: results.length, outputs: outputsOf(st, p) };
}
