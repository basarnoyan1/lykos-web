// Submission's reader stays mounted above the workspace, so closing it restores the editor,
// inspector, and scroll position. A linked output is resolved when its section first opens.
import { store$get as get, store$onProjectReplaced as onProjectReplaced } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { watchNarrowNow } from '../lib/narrow.mjs';
import { lib_paging$JUMP_PAGES as JUMP_PAGES, lib_paging$pagerBar as pagerBar, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink, lib_ui_components$transitionPage as transitionPage } from "../boot.mjs";
import { presentationBlockTitle, hasPresentationContent } from '../lib/submission-presentation.mjs';
import { mountPresentationHtml } from '../lib/presentation-html.mjs';
import { preparePresentationFit, presentationSources, figureSourceKeys, mountExtractedFigure, mountPresentationSource, mountEditedPresentationOutput, presentationDownloadItems } from './presentation-sources.mjs';
import { mountRows, mountPicture, mountTableChart, slideTableShape, slideDrawn } from './presentation-content.mjs';
import { mountSlideNotes, slidePins } from './presentation-notes.mjs';
import { selectedPresentation, selectedPresentationId, showingPresentationList } from './presentation-settings.mjs';
import { mountSlideInspector } from './presentation-inspector.mjs';
export { renderPresentationSettings } from './presentation-settings.mjs';

let session = null;
// Talk view is for a room: a headline, the picture, nothing to operate. Meeting view keeps the controls, the data and the slide's notes.
const VIEW_KEY = 'lykos.presentation.view';
const readView = () => { try { return localStorage.getItem(VIEW_KEY) === 'talk' ? 'talk' : 'meeting'; } catch { return 'meeting'; } };
const saveView = view => { try { localStorage.setItem(VIEW_KEY, view); } catch {} };
export const canPresent = () => !showingPresentationList() && selectedPresentation(get()).blocks.length > 0;

function showSource(host, key) {
  return mountPresentationSource(host, key).catch(err => {
    host.textContent = `Could not open this source. ${err.message}`;
  });
}

/** Keep the slide or imported report mounted so its chart, filters and reading position survive the trip to a source. */
function openPresentationDetail(host, index, name, backLabel, returnFocus, draw) {
  if (!host.isConnected) return;
  const scroll = host.closest('.presentation-scroll'), top = scroll.scrollTop, left = scroll.scrollLeft;
  const linked = document.createElement('section');
  linked.className = 'presentation-linked';
  linked.innerHTML = uiBar({ kind: 'head', label: 'Source detail', id: `presentation-linked-${index}`,
    lead: { title: name, level: 'h3', back: { id: `presentation-return-${index}`, label: backLabel } } }) + '<div class="presentation-source"></div>';
  host.append(linked);
  host.classList.add('presentation-inspecting');
  const back = linked.querySelector('[data-act="back"]');
  back.onclick = () => {
    linked.remove();
    host.classList.remove('presentation-inspecting');
    returnFocus();
    scroll.scrollTo(left, top);
    transitionPage(host);
  };
  back.focus();
  draw(linked.querySelector('.presentation-source'));
  transitionPage(linked);
}

function showReport(host, block, title, sources, index, signal) {
  const report = document.createElement('div');
  host.replaceChildren(report);
  const matches = (Array.isArray(block.matches) ? block.matches : []).filter(m => m?.sourceKey).map(m => ({
    ...m, sourceLabel: sources.find(s => s.key === m.sourceKey)?.title || m.sourceTitle,
  }));
  const dispose = mountPresentationHtml(report, { html: block.html, matches, title, onExit: () => closePresentation(),
    onMatch(match, returnFocus) {
      openPresentationDetail(host, index, match.sourceLabel || match.label || 'Linked source', 'Back to report', returnFocus, panel => showSource(panel, match.sourceKey));
    },
    onTable(table, returnFocus) {
      openPresentationDetail(host, index, table.title, 'Back to report', returnFocus, panel => mountRows(panel, table.title, table.columns, table.rows));
    },
  });
  signal.addEventListener('abort', dispose, { once: true });
}

function showExtractedSources(section, block, sources, index, displayedKey) {
  const names = new Map();
  for (const match of Array.isArray(block.matches) ? block.matches : []) {
    if (!match?.sourceKey || match.sourceKey === displayedKey || names.has(match.sourceKey)) continue;
    names.set(match.sourceKey, sources.find(s => s.key === match.sourceKey)?.title || match.sourceTitle || 'Linked project item');
  }
  if (!names.size) return;
  const links = [...names].map(([key, label]) => uiLink({ label, icon: 'link', attrs: { 'data-slide-source': key } }));
  section.insertAdjacentHTML('beforeend', `<dl class="props presentation-source-links"><dt>${links.length === 1 ? 'Source' : 'Sources'}</dt><dd>${links.join('')}</dd></dl>`);
  section.lastElementChild.onclick = event => {
    const link = event.target.closest('button[data-slide-source]');
    if (!link) return;
    const key = link.dataset.slideSource;
    openPresentationDetail(section, index, names.get(key), 'Back to slide', () => link.focus({ preventScroll: true }), panel => showSource(panel, key));
  };
}

function importedImage(block, title) {
  if (!/^data:image\/(?:svg\+xml|png|jpe?g|webp|gif|avif|bmp|x-icon)[;,]/i.test(block.image)) return null;
  const image = document.createElement('img');
  image.alt = title;
  image.decoding = 'async';
  image.src = block.image;
  return image;
}

async function fillSection(section, block, title, sources, index, { talk = false, signal = session.events.signal } = {}) {
  const host = section.querySelector('[data-presentation-body], .presentation-extracted > .ui-disclosure-body');
  const original = () => importedImage(block, title);
  if (block.outputSpec) {
    try {
      await mountEditedPresentationOutput(host, block, original);
      if (!talk && host.isConnected) showExtractedSources(section, block, sources, index);
      return;
    } catch {
      if (!host.isConnected) return;
    }
  }
  if (block.kind === 'text') {
    const p = document.createElement('p');
    p.className = 'presentation-text';
    p.textContent = block.text;
    host.replaceChildren(p);
  } else if (hasPresentationContent(block)) {
    let displayedKey;
    if (block.kind === 'table') {
      // a table is shown as its chart unless the slide asks for the table; the rows stay one press away in a meeting
      // a slide whose drawing fails says so in its body, never a blank page above its Source line
      try {
        const charted = block.chart !== 'table' && mountTableChart(host, title, block.columns, block.rows, get(), { choice: block.chart || '', fit: talk ? 'talk' : 'meeting', showData: !talk });
        if (!charted) { const shown = slideTableShape(block.columns, block.rows); mountRows(host, title, shown.columns, shown.rows, undefined, 12); }
      } catch (error) {
        console.error(error);
        host.textContent = `The table could not be drawn: ${error.message}`;
      }
    } else {
      for (const key of figureSourceKeys(block)) {
        if (!host.isConnected) return;
        if (await mountExtractedFigure(host, key, title, original)) {
          displayedKey = key;
          break;
        }
      }
      if (!displayedKey && host.isConnected) {
        const image = original();
        if (image) await mountPicture(host, title, image, get());
        else host.textContent = 'The figure is unavailable.';
      }
    }
    if (!talk && host.isConnected) showExtractedSources(section, block, sources, index, displayedKey);
  } else if (block.kind === 'html') showReport(host, block, title, sources, index, signal);
  else await showSource(host, block.sourceKey);
  // a slide's caption is its one plain line under the drawing (the owner, 28 Nov 2026: footnotes were a wall of methods with file
  // paths): it stands in for the source's own notes, which the manuscript keeps; the method is in the slide's notes
  const line = block.caption || block.outputNotes;
  if (line && host.isConnected) {
    if (block.caption) host.querySelectorAll('.out-notes').forEach(n => n.remove());
    const notes = document.createElement('p');
    notes.className = 'out-notes';
    notes.textContent = line;
    host.after(notes);
  }
}

// A slide's pins over its picture: numbered marks at fractions of the drawing, a chart's on the page they were placed on.
// The picture is drawn again on a page turn or a width change, so the marks follow each drawing.
function showPins(section, block) {
  const media = section.querySelector('[data-presentation-media]');
  if (!media) return;
  const draw = () => {
    media.querySelectorAll(':scope > .presentation-pin').forEach(pin => pin.remove());
    if (!media.firstElementChild) return;
    const page = Number(media.dataset.page || 1);
    slidePins(block).forEach((pin, i) => {
      if ((pin.page || 1) !== page) return;
      const mark = document.createElement('span');
      mark.className = 'presentation-pin';
      mark.textContent = String(i + 1);
      mark.title = pin.text;
      mark.style.left = `${Math.max(0, Math.min(1, pin.x)) * 100}%`;
      mark.style.top = `${Math.max(0, Math.min(1, pin.y)) * 100}%`;
      media.append(mark);
    });
  };
  section._pins?.disconnect();
  const watch = new MutationObserver(records => { if (records.some(r => [...r.addedNodes].some(n => !n.classList?.contains('presentation-pin')))) draw(); });
  watch.observe(media, { childList: true });
  section._pins = watch;
  draw();
}

/** Waits for a press on the slide's picture: answers { x, y, page } as fractions of it, or null on Escape or a slide without one. */
function placePin(section, signal) {
  const media = section.querySelector('[data-presentation-media]');
  if (!media?.firstElementChild) return Promise.resolve(null);
  return new Promise(resolve => {
    const status = document.createElement('p');
    status.className = 'meta presentation-pin-status';
    status.setAttribute('role', 'status');
    status.textContent = 'Click the picture where the pin goes';
    media.closest('.presentation-picture')?.before(status);
    section.dataset.pinning = '';
    const done = value => {
      delete section.dataset.pinning;
      status.remove();
      media.removeEventListener('click', press, true);
      document.removeEventListener('keydown', key, true);
      resolve(value);
    };
    const press = e => {
      e.preventDefault(); e.stopPropagation();
      const box = media.getBoundingClientRect();
      done({ x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height, page: Number(media.dataset.page || 1) });
    };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
    media.addEventListener('click', press, true);
    document.addEventListener('keydown', key, true);
    signal?.addEventListener('abort', () => done(null), { once: true });
  });
}

function slideControls(block, title, index, { heading = false, talk = false } = {}) {
  // a talk slide has nothing to operate: its title is the slide's heading
  if (talk && heading) return `<h2 class="presentation-talk-title">${esc(title.replace(/^(?:Table|Figure):\s+(?=\S)/, ''))}</h2>`;
  if (!['figure', 'table', 'dataset'].includes(block.kind)) return heading ? `<h2>${esc(title)}</h2>` : '';
  const id = `presentation-slide-${index}`;
  return uiBar({ kind: heading ? 'head' : 'tools', id, label: `${title} controls`,
    ...(heading ? { cls: 'ui-multiline-title', lead: { title, level: 'h2' } } : {}),
    actions: [{ id: id + '-download', label: 'Download', icon: 'download', menu: true }],
  });
}

function wireSlideDownload(section, block, title, index) {
  const button = section.querySelector(`#presentation-slide-${index}-download`);
  if (!button) return;
  const report = text => {
    if (!section.isConnected) return;
    let message = section.querySelector('[data-slide-download-status]');
    if (!text) { message?.remove(); return; }
    if (!message) {
      message = document.createElement('p');
      message.className = 'meta';
      message.dataset.slideDownloadStatus = '';
      message.setAttribute('role', 'status');
      section.querySelector('.presentation-source, .ui-disclosure-body')?.before(message);
    }
    message.textContent = text;
  };
  button.onclick = () => {
    report('');
    const items = presentationDownloadItems(get(), block, title, report);
    if (items.length) showMenu(button, items, { align: 'end' });
    else report('No download is available for this slide.');
  };
}

export function present({ fullScreen = false } = {}) {
  const state = get(), { title, blocks } = selectedPresentation(state), deckId = selectedPresentationId(state);
  if (session || !blocks.length) return;
  let view = readView();
  const previous = document.activeElement;
  const sources = presentationSources(state, blocks);
  // slides when a slide shows imported content; in Talk view also when a figure or table is drawn live from its source (29 Nov 2026: Sham's
  // Meeting report Nov 28, every slide live since the owner's rule of 28 Nov, opened in Talk view as one document). Meeting view keeps
  // linked sources side by side in one document.
  const pagedIn = v => blocks.some(b => hasPresentationContent(b) || (v === 'talk' && ['figure', 'table'].includes(b.kind) && !!b.sourceKey));
  const paged = pagedIn(view);
  const stage = document.createElement('section');
  stage.className = paged ? 'presentation-focus presentation-paged' : 'presentation-focus';
  stage.dataset.view = view;
  stage.setAttribute('aria-label', 'Presentation');
  const name = title.trim() || state.paper?.title || state.project?.name || 'Presentation';
  const indexed = blocks.length > 1;
  stage.innerHTML = `<header class="presentation-titlebar" data-tauri-drag-region="deep">${uiBar({ kind: 'head', id: 'presentation-titlebar', label: 'Presentation',
    lead: { title: name, level: 'h2', back: { id: 'presentation-back', label: 'Back to presentation settings' } },
    actions: [{ id: 'presentation-talk', label: 'Talk view', icon: 'full-size', keep: true, attrs: { 'aria-pressed': String(view === 'talk') } },
      ...(paged ? [{ id: 'presentation-notes-toggle', label: 'Notes', icon: 'note', keep: true, presence: 'reserve',
        attrs: { 'aria-controls': 'presentation-notes', 'aria-expanded': 'false' } }] : []),
      ...(indexed ? [{ id: 'presentation-index-toggle', label: 'Slide index', icon: 'list', keep: true,
        attrs: { 'aria-expanded': 'false', 'aria-controls': 'presentation-index' } }] : [])] })}</header>
    <div class="presentation-stage">
      ${indexed ? '<nav id="presentation-index" aria-label="Slide index" hidden></nav>' : ''}
      <div class="presentation-scroll"><article class="presentation-document" aria-label="${esc(name)}"></article></div>
      ${paged ? '<p class="presentation-progress meta" role="status"></p>' : ''}
      <aside class="presentation-inspector" id="slide-details" aria-label="Slide details" hidden></aside>
      ${paged ? '<aside id="presentation-notes" class="presentation-notes" aria-label="Slide notes"></aside>' : ''}
    </div>
    ${paged && blocks.length > 1 ? '<footer id="presentation-pages" class="presentation-footer"></footer>' : ''}`;
  let article = stage.querySelector('article');
  const titles = blocks.map(block => presentationBlockTitle(block, sources));
  const obscured = [...document.querySelectorAll('body > aside, body > main, body > .side-grip, body > #side-toggle')].filter(e => !e.inert);
  const events = new AbortController();
  const originalFullScreen = document.fullscreenElement;
  session = { stage, previous, obscured, events, removeListener: onProjectReplaced(() => closePresentation()), ownsFullScreen: false };
  const current = session;
  obscured.forEach(el => { el.inert = true; });
  document.body.classList.add('presenting');
  document.body.append(stage);
  const back = stage.querySelector('#presentation-back');
  back.onclick = () => closePresentation();
  // Opened from the keyboard, Back takes focus and shows its ring. Opened with the pointer, the title bar holds focus without one, so
  // WebKit draws no ring around Back that nobody asked for; the arrows still turn the slide and Tab reaches Back.
  const titlebar = stage.querySelector('.presentation-titlebar');
  if (previous?.matches?.(':focus-visible')) back.focus({ preventScroll: true });
  else { titlebar.tabIndex = -1; titlebar.focus({ preventScroll: true }); }
  const scroll = article.parentElement, footer = stage.querySelector('.presentation-footer');
  const indexPanel = stage.querySelector('#presentation-index'), indexToggle = stage.querySelector('#presentation-index-toggle');
  let indexButtons = [];
  let sectionIndex = 0;
  const setCurrent = index => {
    indexButtons[sectionIndex]?.removeAttribute('aria-current');
    sectionIndex = index;
    indexButtons[index]?.setAttribute('aria-current', 'location');
  };
  const closeIndex = () => {
    indexPanel.hidden = true;
    indexToggle.setAttribute('aria-expanded', 'false');
    indexToggle.focus({ preventScroll: true });
  };
  if (indexToggle) indexToggle.onclick = () => {
    if (!indexPanel.hidden) { closeIndex(); return; }
    inspector.close(false);
    if (!indexButtons.length) {
      indexPanel.innerHTML = `<ol>${titles.map((title, index) => `<li>${uiLink({
        label: title, attrs: { 'data-slide-index': index },
      })}</li>`).join('')}</ol>`;
      indexButtons = Array.from(indexPanel.querySelectorAll('button'));
      setCurrent(sectionIndex);
    }
    indexToggle.setAttribute('aria-expanded', 'true');
    indexPanel.hidden = false;
    indexButtons[sectionIndex].focus();
  };
  if (indexPanel) indexPanel.onclick = e => {
    const button = e.target.closest('[data-slide-index]');
    if (!button) return;
    const index = Number(button.dataset.slideIndex);
    closeIndex();
    if (paged) drawPage(index);
    else {
      setCurrent(index);
      const section = article.children[index];
      section.open = true;
      section.scrollIntoView({ block: 'start' });
    }
  };
  // Keep only the last few completed slides. Revisiting one reuses its drawing
  // and controls without mounting the whole deck or retaining its reports.
  const recent = new Map(), retainedSlides = 3;
  let position = -1, requested = -1, shownView, pending;
  const progress = stage.querySelector('.presentation-progress');
  events.signal.addEventListener('abort', () => pending?.abort(), { once: true });
  const notesPanel = stage.querySelector('#presentation-notes');
  const notesToggle = stage.querySelector('#presentation-notes-toggle');
  let notesPreference = null, placingPin = false;
  const inspector = mountSlideInspector(stage, arrangeNotes);
  function arrangeNotes() {
    const compact = stage.hasAttribute('data-narrow');
    const inspecting = !inspector.panel.hidden;
    scroll.inert = inspecting && compact;
    if (!notesPanel) return;
    const open = !inspecting && view === 'meeting' && (notesPreference ?? !compact) && !(placingPin && compact);
    if (!open && notesPanel.contains(document.activeElement)) notesToggle.focus({ preventScroll: true });
    notesToggle.hidden = view === 'talk';
    notesToggle.setAttribute('aria-expanded', String(open));
    notesPanel.hidden = !open;
    scroll.inert = (open || inspecting) && compact;
  }
  if (notesToggle) {
    notesToggle.onclick = () => { const show = notesPanel.hidden; inspector.close(false); notesPreference = show; arrangeNotes(); };
  }
  watchNarrowNow(stage, 769);
  stage.addEventListener('ui-width', arrangeNotes, { signal: events.signal });
  arrangeNotes();
  const talkToggle = stage.querySelector('#presentation-talk');
  talkToggle.onclick = () => {
    inspector.close(false);
    view = view === 'talk' ? 'meeting' : 'talk';
    saveView(view);
    // the other view shows this deck as slides where this one shows a document, or the other way round: it is opened again in that view
    if (pagedIn(view) !== paged) { const fullScreen = !!session?.ownsFullScreen; closePresentation(); present({ fullScreen }); return; }
    stage.dataset.view = view;
    talkToggle.setAttribute('aria-pressed', String(view === 'talk'));
    // a slide drawn for the other view is drawn again
    recent.clear();
    arrangeNotes();
    if (paged) drawPage(requested, true);
    talkToggle.focus({ preventScroll: true });
  };
  function drawPage(index, redraw = false) {
    if (index < 0 || index >= blocks.length || (index === requested && !redraw) || session !== current) return;
    inspector.close(false);
    pending?.abort();
    pending = null;
    requested = index;
    progress.textContent = '';
    if (position === index && shownView === view) { drawFooter(); return; }
    const block = blocks[index], heading = titles[index], talk = view === 'talk';
    const controller = new AbortController();
    const cached = recent.get(index);
    if (cached) {
      article.replaceChildren(cached);
      commitPage(index, cached, controller);
      return;
    }
    pending = controller;
    if (position >= 0) transitionPage(article, { loading: true });
    drawFooter();
    // Lay out the next page at its final width. Promote its article in place so an
    // imported iframe keeps its document and a chart never measures a hidden box.
    const next = article.cloneNode(false);
    next.dataset.preparing = '';
    next.inert = true;
    next.setAttribute('aria-hidden', 'true');
    const headline = String(block.headline || '').trim();
    next.innerHTML = `<section class="presentation-section presentation-extracted" data-presentation-kind="${block.kind}">
      ${slideControls(block, heading, index, { heading: true, talk })}${headline ? `<p class="presentation-headline">${esc(headline)}</p>` : ''}<div class="ui-disclosure-body presentation-source"></div></section>`;
    const section = next.firstElementChild;
    scroll.append(next);
    const status = setTimeout(() => { progress.textContent = `Preparing slide ${index + 1} of ${blocks.length}…`; }, position < 0 ? 0 : 180);
    const discard = () => { clearTimeout(status); next.remove(); };
    controller.signal.addEventListener('abort', discard, { once: true });
    requestAnimationFrame(async () => {
      if (controller.signal.aborted) return;
      try {
        await fillSection(section, block, heading, sources, index, { talk, signal: controller.signal });
        // the caption and pins are in place: a part fitted to the slide's height is fitted again with them (presentation-content.mjs)
        slideDrawn(section);
      } catch (error) {
        const body = section.querySelector('.presentation-source');
        body.dataset.presentationError = '';
        body.textContent = `Could not display the slide. ${error.message}`;
      }
      if (controller.signal.aborted) return;
      clearTimeout(status);
      controller.signal.removeEventListener('abort', discard);
      if (talk) section.querySelectorAll('.presentation-source [data-presentation-tools]').forEach(bar => bar.remove());
      wireSlideDownload(section, block, heading, index);
      showPins(section, blocks[index]);
      article.remove();
      article = next;
      delete article.dataset.preparing;
      article.removeAttribute('aria-hidden');
      article.inert = false;
      pending = null;
      progress.textContent = '';
      commitPage(index, section, controller);
    });
  }

  function commitPage(index, section, controller) {
    document.querySelector('body > .chart-card-float')?.setAttribute('hidden', '');
    current.pageEvents?.abort();
    current.pageEvents = controller;
    transitionPage(article);
    position = index;
    shownView = view;
    setCurrent(index);
    const block = blocks[index];
    if (block.kind !== 'html' && !section.querySelector('[data-presentation-error]')) {
      recent.delete(index);
      recent.set(index, section);
      if (recent.size > retainedSlides) recent.delete(recent.keys().next().value);
    }
    scroll.scrollTo(0, 0);
    if (notesPanel) {
      arrangeNotes();
      if (view !== 'talk') mountSlideNotes(notesPanel, { deckId, blockId: block.id, active: () => session === current && position === index,
        // a written pin shows on the slide at once, and stays with the slide when it is drawn again
        changed: () => { const saved = selectedPresentation(get()).blocks.find(b => b.id === block.id); if (saved) { blocks[index] = saved; showPins(section, saved); } },
        placePin: ['figure', 'table', 'dataset'].includes(block.kind) ? async () => {
          placingPin = true; arrangeNotes();
          try { return await placePin(section, current.pageEvents.signal); }
          finally { placingPin = false; arrangeNotes(); }
        } : null });
    }
    drawFooter();
    if (!current.fitStarted) {
      current.fitStarted = true;
      preparePresentationFit(get(), blocks).catch(() => {}); // the slide reports a failure or shows its imported figure when opened
    }
  }

  function drawFooter() {
    if (footer) {
      const index = requested;
      const focused = footer.contains(document.activeElement) && document.activeElement.id;
      const step = (key, name, page, disabled) => ({ key, name, disabled, attrs: { 'data-page': page } });
      footer.innerHTML = pagerBar({ id: 'presentation-pages', label: 'Presentation slides',
        text: position >= 0 ? `${position + 1} of ${blocks.length}` : `${blocks.length} slides`,
        steps: [step('prev', 'Previous slide', index - 1, index === 0),
          step('next', 'Next slide', index + 1, index === blocks.length - 1)],
        jumps: blocks.length > JUMP_PAGES ? [step('first', 'First slide', 0, index === 0),
          step('last', 'Last slide', blocks.length - 1, index === blocks.length - 1)] : [] });
      wirePager(stage, 'presentation-pages', drawPage);
      if (focused) {
        const same = document.getElementById(focused);
        (same && !same.disabled ? same : footer.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
      }
    }
  }

  // The title bar's buttons are a toolbar whose arrow keys move between them; on the reader the arrows turn the slide.
  document.body.addEventListener('keydown', e => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!paged || !direction || e.metaKey || e.ctrlKey || e.altKey || !e.target.closest?.('.presentation-titlebar')) return;
    e.preventDefault(); e.stopPropagation();
    drawPage(requested + direction);
  }, { capture: true, signal: events.signal });
  // Let the reader's controls handle their keys before the workspace's document shortcuts.
  document.body.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.defaultPrevented || e.target.closest?.('[role=menu]')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      const sourceBack = e.target.closest?.('.presentation-linked')?.querySelector('[data-act="back"]');
      if (!inspector.panel.hidden) inspector.close();
      else if (indexPanel && !indexPanel.hidden) closeIndex();
      else if (stage.hasAttribute('data-narrow') && notesPanel && !notesPanel.hidden) { notesPreference = false; arrangeNotes(); notesToggle.focus(); }
      else if (sourceBack) sourceBack.click();
      else closePresentation();
      return;
    }
    const indexButton = e.target.closest?.('[data-slide-index]');
    if (indexButton) {
      const index = Number(indexButton.dataset.slideIndex);
      const next = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: indexButtons.length - 1 }[e.key];
      if (next !== undefined) { e.preventDefault(); indexButtons[next]?.focus(); }
      return;
    }
    if (inspector.panel.contains(e.target)) return;
    if (!paged || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,select,textarea,[contenteditable]')) return;
    let direction = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (view === 'talk' && !e.target.closest?.('.presentation-linked, [data-presentation-pages]')) {
      direction ||= { PageUp: -1, PageDown: 1 }[e.key];
      if (e.key === ' ' && !e.target.closest?.('button,a,summary,[role="button"]')) direction = e.shiftKey ? -1 : 1;
    }
    if (direction) { e.preventDefault(); drawPage(requested + direction); }
  }, { signal: events.signal });
  if (fullScreen && !originalFullScreen && document.fullscreenEnabled) {
    const root = document.documentElement;
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && current.ownsFullScreen) closePresentation();
    }, { signal: events.signal });
    root.requestFullscreen().then(() => {
      if (session === current) current.ownsFullScreen = true;
      else if (!session && document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    }, () => {
      if (session !== current) return;
      const notice = document.createElement('p');
      notice.className = 'meta'; notice.setAttribute('role', 'status');
      notice.textContent = 'Full screen is unavailable in this window.';
      article.prepend(notice);
    });
  }
  if (paged) {
    drawPage(0);
    return;
  }
  article.innerHTML = blocks.map((block, i) => disclosure({ title: titles[i], open: i === 0 || block.kind === 'text',
    className: 'presentation-section', attrs: { 'data-presentation-kind': block.kind },
    body: slideControls(block, titles[i], i) + '<div class="presentation-source" data-presentation-body></div>' })).join('');
  Array.from(article.querySelectorAll('.presentation-section')).forEach((section, i) => {
    let loaded = false;
    const load = () => {
      if (loaded || !section.open || session !== current) return;
      loaded = true;
      fillSection(section, blocks[i], titles[i], sources, i).catch(error => {
        if (section.isConnected) section.querySelector('[data-presentation-body]').textContent = `Could not display the slide. ${error.message}`;
      });
    };
    wireSlideDownload(section, blocks[i], titles[i], i);
    section.addEventListener('toggle', load);
    load();
  });
}

export function closePresentation() {
  if (!session) return;
  const { stage, previous, obscured, events, pageEvents, removeListener, ownsFullScreen } = session;
  session = null;
  pageEvents?.abort();
  events.abort();
  removeListener();
  if (ownsFullScreen && document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {});
  stage.remove();
  document.querySelector('body > .chart-card-float')?.setAttribute('hidden', '');
  document.body.classList.remove('presenting');
  obscured.forEach(el => { el.inert = false; });
  const launcher = document.getElementById('sb-present');
  (launcher?.getClientRects().length ? launcher : previous?.isConnected ? previous : document.querySelector('[data-sb-show="presentation"]'))?.focus({ preventScroll: true });
}
