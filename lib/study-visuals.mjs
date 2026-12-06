import { studyVisualsFor } from './addons.mjs';
import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";

/** An extension reads study-level values, identified by their extraction field. */
export const studyFields = st => st.values.flatMap(g => g.rows).filter(r => !/[~@]/.test(String(r.field || '')))
  .map(r => ({ label: r.label, text: r.text }));

export function drawStudyVisuals(slot, study) {
  if (!slot?.isConnected) return;
  const width = Math.max(280, Math.min(560, Math.floor(slot.clientWidth || 560)));
  slot.innerHTML = studyVisualsFor({ label: study.label, fields: studyFields(study) }, { width }).map(v =>
    `<h2>${esc(v.title)}${v.source ? `<span class="meta"> from ${esc(v.source)}</span>` : ''}</h2><figure class="sp-figure">${sanitizeSvg(v.svg)}${v.note ? `<figcaption class="meta">${esc(v.note)}</figcaption>` : ''}</figure>`
  ).join('');
}
