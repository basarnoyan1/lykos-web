// One review's flow diagram in its own template (lib/reviews.mjs): PRISMA 2020
// or PRISMA-IPD, drawn from the project as that review sees it. Reporting, the
// export bundle and Tables and figures draw a review's figure through here, so
// each figure is tied to its review and its searches.
import { flowOptions, flowReady } from './flow-analysed.mjs';
import { reviewOf, scoped } from './reviews.mjs';
import { prismaData } from './prisma-counts.mjs';
import { prismaFlow, prismaFlowPptx } from './prisma-flow.mjs';
import { prismaIpdData, prismaIpdFlow, ipdCountRows, reconcileChecks, IPD_FIELDS } from './prisma-ipd.mjs';
import { prismaCountRows } from './submission.mjs';

/** The review, the project as it sees it, and its figure's title: the one review of a project keeps the drawing's own. */
function flowOf(s, id) {
  const r = reviewOf(s, id), st = scoped(s, r.id);
  const title = r.main && !(s.reviews || []).some(x => x.id !== r.id) ? undefined : `${r.name}: ${r.template === 'prisma-ipd' ? 'PRISMA-IPD' : 'PRISMA 2020'} flow diagram`;
  return { r, st, titled: title ? { title } : {} };
}

/** Resolves when the review's diagram drawn now has its analysed boxes (lib/flow-analysed.mjs flowReady). */
export async function reviewFlowReady(s, id) {
  const { r } = flowOf(s, id);
  if (r.template !== 'prisma-ipd') await flowReady(s);
}

/**
 * The review's diagram as SVG. `interactive` marks PRISMA 2020's boxes as targets (the screen copy only). `layout` and `page` ({ w } in inches of the
 * unit's own size, 96 px to the inch on screen) choose PRISMA 2020's landscape or portrait drawing (prismaFlow); PRISMA-IPD has one layout.
 */
export function reviewFlowSvg(s, id, { interactive = false, style = null, layout, page } = {}) {
  const { r, st, titled } = flowOf(s, id);
  if (r.template === 'prisma-ipd') return prismaIpdFlow(prismaIpdData(st), { style, interactive, ...titled });
  return prismaFlow(prismaData(st), flowOptions(st, { interactive, style, layout, page, ...titled, results: s }));
}

/**
 * The review's diagram as an editable PowerPoint file (the bytes of a .pptx), the same layout as its SVG (lib/prisma-flow.mjs
 * prismaFlowPptx). PRISMA 2020 only: null for a PRISMA-IPD review, whose diagram is not laid out as a scene.
 */
export async function reviewFlowPptx(s, id, { style = null } = {}) {
  const { r, st, titled } = flowOf(s, id);
  if (r.template === 'prisma-ipd') return null;
  await flowReady(s);
  return prismaFlowPptx(prismaData(st), flowOptions(st, { style, ...titled, results: s }));
}

/** The review's counts as rows [label, count, source] for a CSV beside its figure. */
export function reviewCountRows(s, id) {
  const r = reviewOf(s, id), st = scoped(s, r.id);
  return r.template === 'prisma-ipd' ? ipdCountRows(st).map(x => [x.label, x.count, x.source]) : prismaCountRows(st).map(x => [x.label, x.count, x.source]);
}

/**
 * A PRISMA-IPD review's checks in the shape of PRISMA 2020's (lib/prisma-counts.mjs flowChecks): [{ name, ok, note? }]. A sum that does not
 * add up fails; a missing, untracked or stale patient analysis is a note on the analysed counts, which the drawing still carries.
 * Null for a PRISMA 2020 review: its callers keep their own flowChecks.
 */
export function ipdFlowChecks(s, id) {
  const { r, st } = flowOf(s, id);
  if (r.template !== 'prisma-ipd') return null;
  const all = reconcileChecks(prismaIpdData(st));
  return [...all.filter(x => x.kind === 'sum').map(x => ({ name: x.text, ok: false })),
    ...all.filter(x => x.kind === 'analysis').map(x => ({ name: 'Analysed counts', ok: true, note: x.text })),
    ...(all.some(x => x.kind === 'sum') ? [] : [{ name: 'PRISMA-IPD counts add up', ok: true }])];
}
/** The PRISMA-IPD counts a review's diagram still shows as NA, as fields { id, label }; null for a PRISMA 2020 review. */
export function ipdFlowBlank(s, id) {
  const { r, st } = flowOf(s, id);
  if (r.template !== 'prisma-ipd') return null;
  const d = prismaIpdData(st);
  return IPD_FIELDS.filter(f => d[f.id] == null || d[f.id] === '');
}
