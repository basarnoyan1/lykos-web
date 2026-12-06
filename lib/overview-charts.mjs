// Overview's two charts (Lykos v1 interface plan, Overview; Başar 5 Dec 2026: "i like progress bars charts etc"): the proof checker's
// statuses over Patient data as one stacked bar, and the patients of the saved survival analysis by group as horizontal bars. Every
// word on them is a stored label (the proof statuses' names, the analysis's group names) and every number a stored count; nothing is
// computed here but sums and shares. HTML only; views/overview.mjs places them.
import { CELL_STATUS, CELL_ORDER } from './patient-proof.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_dates$num as num } from "../boot.mjs";

// hue only where the reading is conventional: proven is good, an open check is a warning, the rest neutral
const TONE = { proven: 'good', unproven: 'warn', conflict: 'bad', error: 'bad', changed: 'warn', none: 'none' };
const pct = x => `${Math.round(x * 10000) / 100}%`;

/** The proof statuses of Patient data, in the checker's order, the empty ones left out: [{ key, label, n, tone }]. */
export function proofSegments(t) {
  if (!t?.byStatus) return [];
  return CELL_ORDER.filter(k => (t.byStatus[k] || 0) > 0)
    .map(k => ({ key: k, label: CELL_STATUS[k].label || 'Not checked', n: t.byStatus[k], tone: TONE[k] || 'plain' }));
}

/** One stacked bar and its legend; null when the checker has no reading yet. */
export function proofChart(t) {
  const segs = proofSegments(t);
  const total = segs.reduce((a, s) => a + s.n, 0);
  if (!total) return null;
  let x = 0;
  const rects = segs.map(s => { const w = s.n / total, r = `<rect class="ov-ch-${s.tone}" data-seg="${s.key}" x="${pct(x)}" y="0" width="${pct(w)}" height="8"><title>${esc(s.label)}: ${num(s.n)}</title></rect>`; x += w; return r; }).join('');
  const proven = t.byStatus.proven || 0;
  return { status: `${num(proven)} of ${num(total)}`,
    html: `<div class="ov-ch">
      <svg class="ov-ch-stack" width="100%" height="8" role="img" aria-label="Patient values by proof status: ${segs.map(s => `${esc(s.label)} ${s.n}`).join(', ')}">${rects}</svg>
      <ul class="ov-ch-legend">${segs.map(s => `<li><span class="ov-ch-key ov-ch-${s.tone}" aria-hidden="true"></span><span class="ov-ch-name">${esc(s.label)}</span><span class="ov-ch-n">${num(s.n)}</span></li>`).join('')}</ul>
    </div>` };
}

/** The saved survival analysis's groups with their patients: [{ label, n }], or [] when there is none. */
export function groupCounts(survival) {
  const g = survival?.km?.groups, n = survival?.km?.n;
  if (!Array.isArray(g) || !Array.isArray(n) || g.length !== n.length) return [];
  return g.map((label, i) => ({ label: String(label), n: Number(n[i]) || 0 })).filter(r => r.label);
}

/** Horizontal bars, one per group, longest at full width; null when there are no groups. */
export function groupChart(survival) {
  const rows = groupCounts(survival);
  if (!rows.length) return null;
  const max = Math.max(...rows.map(r => r.n)) || 1, total = rows.reduce((a, r) => a + r.n, 0);
  return { status: `${num(total)} patients`,
    html: `<ul class="ov-ch ov-ch-bars" aria-label="Patients by group">${rows.map(r => `<li><span class="ov-ch-name" title="${esc(r.label)}">${esc(r.label)}</span>
      <svg class="ov-ch-line" width="100%" height="8" aria-hidden="true"><rect class="ov-ch-track" x="0" y="0" width="100%" height="8" rx="2"/><rect class="ov-ch-plain" x="0" y="0" width="${pct(r.n / max)}" height="8" rx="2"/></svg>
      <span class="ov-ch-n">${num(r.n)}</span></li>`).join('')}</ul>` };
}
