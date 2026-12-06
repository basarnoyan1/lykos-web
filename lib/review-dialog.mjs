// The review dialog (docs/Evidence_Checks.md, "Dialog"): the one full-size modal that steps through a queue of items over any page, as an
// enlarged figure is the one full-size modal of a figure (lib/figure.mjs). Registered in dialogs.json (kind enlarge: a full-size surface
// with no tier); its frame is .rv-body in evidence-checks.css; what it holds (a head bar, a scrolling body, a foot bar) is the caller's,
// built with the shared bar builders. Escape and a press on the scrim close it; focus goes back where it was.
import { lib_text$esc as esc } from "../boot.mjs";

/** Opens the dialog holding `html`; `onMount(dialog, close)` wires it. Resolves to what `close(value)` is given (null for Escape). */
export function reviewDialog({ id, label, html, onMount }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'review-dialog';
    d.dataset.dialog = id;
    d.setAttribute('aria-label', label);
    d.innerHTML = `<div class="rv-body">${html}</div>`;
    document.body.append(d);
    const previous = document.activeElement;
    let done = false;
    const close = v => { if (done) return; done = true; d.close(); d.remove(); resolve(v ?? null); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
    d.addEventListener('cancel', e => { e.preventDefault(); close(null); });
    d.addEventListener('mousedown', e => { if (e.target === d) close(null); });
    onMount?.(d, close);
    d.showModal();
  });
}
export const reviewLabel = text => esc(text);
