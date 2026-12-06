// A slide's fitting to its window (plan §4.15e): the rows a slide's table holds measured against the slide's bottom edge, shared by the app's
// presentation (views/presentation-content.mjs) and the summary page's Slides (viewer/results-viewer.mjs), which may not import a view.
import { lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { tableState } from './data-table.mjs';

/**
 * How far a slide reaches below the window that shows it, in px (0 off a slide, or in the inspector or a source opened beside it). A slide
 * being prepared is laid out hidden, with no block padding, beside the one shown: its section is measured against the scroll box less the
 * shown slide's padding, so the answer is the same before and after it is shown. 0 in a document of several slides.
 */
export function slideExcess(host) {
  const article = host.closest('.presentation-document'), scroll = host.closest('.presentation-scroll');
  if (!article || !scroll || host.closest('.presentation-inspector, .presentation-linked')) return 0;
  // a document of several slides (Meeting view's linked sources) is read by scrolling: only a slide shown alone has a bottom edge
  if (article.querySelectorAll(':scope > .presentation-section').length !== 1) return 0;
  const parts = [...article.children].filter(el => el.getClientRects().length);
  if (!parts.length) return 0;
  const shown = article.hasAttribute('data-preparing') ? [...scroll.children].find(a => a !== article && a.matches('.presentation-document:not([data-preparing])')) : article;
  const px = (cs, k) => parseFloat(cs[k]) || 0, a = getComputedStyle(shown || article), sc = getComputedStyle(scroll);
  const top = Math.min(...parts.map(el => el.getBoundingClientRect().top - px(getComputedStyle(el), 'marginTop')));
  const bottom = Math.max(...parts.map(el => el.getBoundingClientRect().bottom + px(getComputedStyle(el), 'marginBottom')));
  const room = scroll.clientHeight - px(sc, 'paddingTop') - px(sc, 'paddingBottom') - px(a, 'paddingTop') - px(a, 'paddingBottom') - px(a, 'borderTopWidth') - px(a, 'borderBottomWidth');
  return bottom - top - room;
}

/**
 * A slide's table holds on a page the rows its height shows (measured, not guessed): no row is scrolled out of the table's box or pushed
 * below the slide's bottom edge, with the pager, the p legend and the line under it in view (the owner, 28 Nov 2026: rows clipped at the
 * bottom; 29 Nov: slide 45's sixth row under the fold at 1280x720). `mount()` draws `spec` into `host`; `pageSize` is the page asked for.
 * Measured again when the slide changes width. The inspector and a source opened beside the slide keep their pages.
 */
export function fitSlidePages(host, { id, spec, mount, pageSize }) {
  if (!host.closest('.presentation-document') || host.closest('.presentation-inspector, .presentation-linked')) return;
  const regionOf = () => host.querySelector('.ui-table-region');
  const fit = () => {
    if (!host.isConnected || !regionOf()?.clientHeight) return;
    if (spec.pageSize !== pageSize) { spec.pageSize = pageSize; tableState(id).page = 1; mount(); }
    for (let tries = 0; tries < 4; tries++) {
      const r = regionOf(), inner = r.scrollHeight - r.clientHeight, outer = slideExcess(host);
      if (inner <= 1 && outer <= 1) break;
      const rows = [...r.querySelectorAll('tbody > tr')].filter(tr => !tr.hasAttribute('data-pinned'));
      if (!rows.length) break;
      // the rows' visible bottom: the box's own when it scrolls, else the last row's; the slide's excess is taken off it
      const seen = inner > 1 ? r.getBoundingClientRect().bottom - (r.offsetHeight - r.clientHeight) : rows.at(-1).getBoundingClientRect().bottom;
      const limit = seen - Math.max(0, outer) + 0.5;
      // the pager comes with a second page: when it is not drawn yet, its height is taken off too
      const pagerRoom = host.querySelector(`#${CSS.escape(`${id}-pages`)}`) ? 0 : PAGER_ROOM;
      const shown = rows.filter(tr => tr.getBoundingClientRect().bottom <= limit - pagerRoom).length;
      const size = Math.max(1, Math.min(shown, rows.length - 1));
      if (size >= spec.pageSize) break;
      spec.pageSize = size; tableState(id).page = 1; mount();
    }
    // the cut is made in whole rows of uneven height, so a page may hold one more: grown back a row at a time while all of it shows
    const over = () => { const r = regionOf(); return !r || r.scrollHeight - r.clientHeight > 1 || slideExcess(host) > 1; };
    const most = Math.min(pageSize, spec.rows.filter(r => !r.pinned).length);
    while (spec.pageSize < most && !over()) {
      spec.pageSize++; tableState(id).page = 1; mount();
      if (over()) { spec.pageSize--; tableState(id).page = 1; mount(); break; }
    }
  };
  // heard from the width engine as the slide's charts are (Talk view, a resized window)
  // one listener a host: a table drawn again on the same slide (the moderators' permutation p) is fitted with its new spec only
  host.__slideFit?.(); host.__slideFit = watchWidth(host, fit); fit();
  watchSlideHeight(host, fit);
}

/**
 * Calls `fit` again once the whole slide is drawn, when it then reaches past its bottom edge: the slide's caption and pins are added after
 * its source has drawn (views/submission-presentation.mjs fillSection, which sends `slide-fit` to each `[data-slide-fit]` while the slide
 * is still hidden), so the page is cut again before the slide is shown (29 Nov 2026: the cumulative forest ran 9 px below at 1280x720 by
 * its caption).
 */
export function watchSlideHeight(host, fit) {
  host.__slideDrawn && host.removeEventListener('slide-fit', host.__slideDrawn);
  host.__slideDrawn = () => { if (host.isConnected && slideExcess(host) > 1) fit(); };
  host.addEventListener('slide-fit', host.__slideDrawn);
  host.setAttribute('data-slide-fit', '');
}
/** Tells a drawn slide's fitted parts (watchSlideHeight) that all of the slide is in place. */
export function slideDrawn(section) {
  section.querySelectorAll('[data-slide-fit]').forEach(el => el.dispatchEvent(new Event('slide-fit')));
}
// a pager's height when the page has not drawn one yet (a bar of the control height and its padding)
const PAGER_ROOM = 44;
