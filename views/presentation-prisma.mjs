// Present the live Reporting flow with the PRISMA box records inside its slide.
import { reviewFlowSvg } from '../lib/review-flow.mjs';
import { MAIN, reviewOf, scoped } from '../lib/reviews.mjs';
import { boxDetail } from '../lib/prisma-records.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import { lib_ui_components$disclosure as disclosure, lib_ui_components$formField as formField } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { mountPicture, mountRows } from './presentation-content.mjs';

function showBox(host, state, key) {
  const box = boxDetail(state, key);
  if (!box) { host.replaceChildren(); return; }
  const initial = box.parts.find(part => part.count != null) || box.parts[0];
  const options = box.parts.map(part => `<option value="${esc(part.field)}"${part === initial ? ' selected' : ''}>${esc(part.label)}</option>`).join('');
  host.innerHTML = disclosure({ title: box.label, open: true, body:
    (box.parts.length > 1 ? formField('Count in this box', `<select>${options}</select>`) : '') + '<div data-prisma-box-records></div>' });
  const chooser = host.querySelector('select'), content = host.querySelector('[data-prisma-box-records]');
  function draw(part) {
    content.innerHTML = `<p class="meta">${esc(part.label)}: ${part.count ?? 'No count'}</p>`
      + (part.note ? `<p class="meta">${esc(part.note)}</p>` : '') + '<div data-prisma-result-rows></div>';
    if (!part.manual && part.records.length) mountRows(content.querySelector('[data-prisma-result-rows]'), part.label,
      ['Record', 'Title', 'Note'], part.records, record => [record.label, record.title, record.note]);
  }
  if (chooser) chooser.onchange = () => draw(box.parts.find(part => part.field === chooser.value));
  draw(initial);
}

export async function mountPrismaSlide(host, state, title, original) {
  const review = reviewOf(state, MAIN);
  if (review.template !== 'prisma-2020') return false;
  const full = scoped(state, review.id);
  const svg = reviewFlowSvg(state, review.id, { interactive: true, style: figureTokens(null, { medium: 'screen' }) });
  await mountPicture(host, title, { svg }, state, {
    print: () => original?.() || reviewFlowSvg(state, review.id, { style: figureTokens(null, { medium: 'export' }) }),
    inspectBox: (panel, key) => showBox(panel, full, key),
  });
  return true;
}
