// The key results slide over any page (docs/Key_Results.md): the slide lib/key-results-slide.mjs draws from the project's analyses as they
// are now, with Present (full screen), Save picture and Save PowerPoint, and below it the significant results the slide leaves out and why,
// each with the way to its analysis. Opened from the Overview and from Submission › Presentations; it computes when opened, never on a
// page's paint, and it writes nothing to the project.
import { lib_text$esc as esc, lib_text$localDay as today } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { reviewDialog } from '../lib/review-dialog.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { svgToPng } from '../lib/figure-draw.mjs';
import { zip } from '../lib/zip.mjs';
import { keyResults, testText, UPDATING } from '../lib/key-results.mjs';
import { store$get as get, store$subscribe as subscribe, store$getIndexVersion as getIndexVersion } from "../boot.mjs";
import { keyResultsDeck, keyResultsSvg, keyResultsPptx, longDay } from '../lib/key-results-slide.mjs';
import { PPTX_TYPE } from '../lib/flow-pptx.mjs';

const fileStem = s => `Key results${s.project?.name ? ` - ${String(s.project.name).replace(/[\\/:*?"<>|]+/g, ' ').trim()}` : ''} ${today()}`;

/** The deck of a project as it is now: { model, deck, svgs } (a picture a slide). */
export function keyResultsSlides(s = get()) {
  const model = keyResults(s), deck = keyResultsDeck(model, { name: s.project?.name || '', today: today() });
  return { model, deck, svgs: deck.slides.map(keyResultsSvg) };
}
const slidesHtml = svgs => svgs.map((svg, i) => `<figure class="kr-slide" aria-label="Slide ${i + 1} of ${svgs.length}">${svg}</figure>`).join('');

const heldList = held => (held.length ? `<section class="kr-held" aria-label="Not on the slide">
  <h3>Not on the slide</h3>
  ${held.some(f => !f.reasons.every(r => r === UPDATING)) ? `<p class="kr-held-go">${uiLink({ id: 'kr-open', label: 'Open the analysis to run it again', icon: 'analysis' })}</p>` : ''}
  <ul>${held.map(f => `<li><span class="kr-held-name">${esc(f.title)}</span><span class="kr-held-why">${esc(f.reasons.join('; '))}${f.at ? `. Run ${esc(longDay(f.at))}` : ''}</span><span class="kr-held-num">${esc(testText(f))}</span></li>`).join('')}</ul>
</section>` : '');

/**
 * Shows the slide over the whole window, inside the dialog (a modal dialog makes the rest of the page inert, so a layer appended to the
 * page would sit under it), and full screen where the window allows; Escape or a press ends it and leaves the dialog open.
 */
function present(dialog, svgs) {
  const host = document.createElement('div');
  host.className = 'kr-present';
  host.tabIndex = -1;
  host.setAttribute('role', 'img');
  let at = 0;
  const show = i => { at = Math.max(0, Math.min(svgs.length - 1, i)); host.innerHTML = svgs[at]; host.setAttribute('aria-label', `Key results, slide ${at + 1} of ${svgs.length}`); };
  show(0);
  dialog.append(host);
  const back = dialog.querySelector('#kr-present');
  const end = () => {
    if (!host.isConnected) return;
    document.removeEventListener('fullscreenchange', left);
    dialog.removeEventListener('cancel', keep, { capture: true });
    if (document.fullscreenElement === host) document.exitFullscreen().catch(() => {});
    host.remove();
    back?.focus({ preventScroll: true });
  };
  // leaving full screen (the system's Escape) ends the presentation too
  const left = () => { if (document.fullscreenElement !== host) end(); };
  // a press or the next key moves on, and past the last slide ends; the previous keys go back
  host.addEventListener('click', () => (at < svgs.length - 1 ? show(at + 1) : end()));
  const NEXT = new Set(['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter']), BACK = new Set(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace']);
  host.addEventListener('keydown', e => {
    const k = e.key;
    if (k === 'Escape') end();
    else if (NEXT.has(k)) { if (at < svgs.length - 1) show(at + 1); else end(); }
    else if (BACK.has(k)) show(at - 1);
    else if (k === 'Home') show(0);
    else if (k === 'End') show(svgs.length - 1);
    else return;
    e.preventDefault(); e.stopPropagation();
  });
  // the dialog's own Escape closes the dialog: while presenting it ends the presentation instead
  const keep = e => { e.preventDefault(); e.stopImmediatePropagation(); end(); };
  dialog.addEventListener('cancel', keep, { capture: true });
  host.focus();
  if (document.fullscreenEnabled && host.requestFullscreen) host.requestFullscreen().then(() => document.addEventListener('fullscreenchange', left), () => {});
}

/** Opens the dialog. `ctx` is the shell's page context (ctx.go opens a view). */
export function openKeyResults(ctx) {
  const s = get(), stem = fileStem(s);
  let { model, deck, svgs } = keyResultsSlides(s);
  const head = uiBar({ kind: 'head', label: 'Key results', id: 'kr-head', stack: false,
    lead: { title: 'Key results', level: 'h2' },
    actions: [
      { id: 'kr-present', label: 'Present', icon: 'full-size', role: 'primary' },
      { id: 'kr-png', label: 'Save pictures', icon: 'image' },
      { id: 'kr-pptx', label: 'Save PowerPoint', icon: 'download' },
      { id: 'kr-close', label: 'Close', icon: 'close', role: 'quiet', attrs: { 'aria-label': 'Close' } }] });
  const html = `<header class="rv-edge">${head}</header>
    <div class="kr-scroll"><div class="kr-deck">${slidesHtml(svgs)}</div>${heldList(model.held)}</div>`;
  return reviewDialog({ id: 'key-results', label: 'Key results', html, onMount: (d, close) => {
    const on = (id, fn) => d.querySelector(`#${id}`)?.addEventListener('click', fn);
    on('kr-close', () => close());
    on('kr-present', () => present(d, svgs));
    // one picture a slide at three times its size (3840 × 2160), in one ZIP when there are several
    on('kr-png', async () => {
      const pngs = await Promise.all(svgs.map(svg => svgToPng(svg, { scale: 3 })));
      if (pngs.length === 1) return saveFile(pngs[0], `${stem}.png`, 'image/png');
      const blob = await zip(pngs.map((data, i) => ({ name: `${String(i + 1).padStart(2, '0')} ${deck.slides[i].title.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80).trim()}.png`, data })));
      return saveFile(new Uint8Array(await blob.arrayBuffer()), `${stem}.zip`, 'application/zip');
    });
    on('kr-pptx', async () => saveFile(await keyResultsPptx(deck, { png: svg => svgToPng(svg, { scale: 4 }) }), `${stem}.pptx`, PPTX_TYPE));
    const wireOpen = () => on('kr-open', () => { close(); ctx?.go?.('analysis'); });
    wireOpen();
    // an analysis updated by itself while the dialog is open (lib/auto-rerun.mjs): the slide and the list follow it
    let seen = getIndexVersion();
    const stop = subscribe(() => {
      if (!d.isConnected) { stop?.(); return; }
      if (getIndexVersion() === seen) return;
      seen = getIndexVersion();
      ({ model, deck, svgs } = keyResultsSlides(get()));
      const box = d.querySelector('.kr-deck');
      if (box) box.innerHTML = slidesHtml(svgs);
      d.querySelector('.kr-held')?.remove();
      box?.insertAdjacentHTML('afterend', heldList(model.held));
      wireOpen();
    });
    d.addEventListener('close', () => stop?.(), { once: true });
  } });
}
