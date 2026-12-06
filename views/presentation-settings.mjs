// Submission's presentation settings use the same one-open-editor list as its journal records.
import { store$get as get, store$getVersion as getVersion, store$projectGeneration as projectGeneration, store$update as update, store$viewOnly as viewOnly } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_dialog$ask as ask, lib_dialog$formDialog as formDialog } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiGroup as uiGroup, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd } from "../boot.mjs";
import { lib_ui_components$editorRows as editorRows, lib_ui_components$formField as formField, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { lib_dates$plural as plural } from "../boot.mjs";
import { removeWithUndo } from '../lib/undo-removal.mjs';
import { makePresentationBlock, presentationBlockTitle, presentationMeeting, presentationName, presentationOf, presentationsOf, activePresentationId, presentationRecord, removePresentation, hasPresentationContent, ORIGINAL_PRESENTATION, SECTION_KINDS } from '../lib/submission-presentation.mjs';
import { presentationHtmlEntries, presentationReportContent } from '../lib/presentation-html.mjs';
import { readPresentationImage } from './presentation-editor.mjs';
import { meetingHtml, meetingStatus, wireMeeting } from './presentation-meeting.mjs';
import { presentationSources, presentationSourceSpec, presentationDownloadItems } from './presentation-sources.mjs';
import { defaultSlideChart, slideChartOptions } from '../lib/slide-charts.mjs';

let editor = {}, catalog = null;
function availableSources() {
  const generation = projectGeneration(), version = getVersion();
  if (catalog?.generation !== generation || catalog?.version !== version) {
    catalog = { generation, version, sources: presentationSources(get()) };
  }
  return catalog.sources;
}
const selectedDeckId = state => viewOnly() && editor.generation === projectGeneration() && editor.readOnlyDeck
  ? editor.readOnlyDeck : activePresentationId(state);
export const selectedPresentation = state => presentationOf(state, selectedDeckId(state));
export const selectedPresentationId = state => selectedDeckId(state);
export const showingPresentationList = () => editor.generation === projectGeneration() && !!editor.list;
const parsedReports = new WeakMap();
const matchesOf = block => Array.isArray(block.matches) ? block.matches : [];
const option = (value, label, chosen) => `<option value="${esc(value)}"${value === chosen ? ' selected' : ''}>${esc(label)}</option>`;

function sourceOptions(sources, chosen, previous = '') {
  const missing = chosen && !sources.some(s => s.key === chosen)
    ? option(chosen, `${previous || chosen} (unavailable)`, chosen) : '';
  return missing + Object.entries(SECTION_KINDS).map(([kind, title]) => {
    const group = sources.filter(s => s.kind === kind);
    return group.length ? `<optgroup label="${esc(title)}">${group.map(s => option(s.key, s.title, chosen)).join('')}</optgroup>` : '';
  }).join('');
}

function sourceLabel(sources, { sourceKey, sourceTitle }) {
  return sources.find(s => s.key === sourceKey)?.title || `${sourceTitle || 'Project item'} (unavailable)`;
}

function sectionSource(block, sources) {
  if (block.sourceKey) return sourceLabel(sources, block);
  const matches = matchesOf(block);
  if (matches.length) return sourceLabel(sources, matches[0]) + (matches.length > 1 ? ` +${matches.length - 1}` : '');
  if (block.fileName) return block.fileName;
  if (hasPresentationContent(block)) return block.kind === 'figure' ? 'Imported figure' : 'Imported table';
  return '';
}

export function sourceSummary(block, sources, title) {
  const source = sectionSource(block, sources);
  // a source named "Table: Table 2 …" under the heading "Table 2 …" repeats it: the Content column already says Table (ergonomics review, 28 Nov 2026)
  if (source !== title && source.replace(/^[A-Z][a-z]+(?: [a-z]+){0,3}: /, '') !== title) return source;
  return block.fileName && block.fileName !== title ? block.fileName : '';
}

function linkEditor(block, sources, readOnly) {
  const report = block.kind === 'html';
  const entries = matchesOf(block).map((match, i) => {
    const source = sourceLabel(sources, match), label = report ? (match.label || 'Whole report') : source;
    return uiRow({ main: { html: readOnly ? esc(label) : uiLink({ id: `pr-match-${i}`, label, title: 'Edit source link' }),
      detail: report ? [esc(source)] : [], wrap: true } });
  });
  const contentAction = report ? { id: 'pr-extract', label: 'Extract figures and tables', icon: 'import' }
    : { id: 'pr-edit-output', label: block.kind === 'figure' ? 'Edit figure' : 'Edit table', icon: 'rename' };
  const origin = block.fileName || (report ? 'Imported report' : block.kind === 'figure' ? 'Imported figure' : 'Imported table');
  const head = uiBar({ kind: 'head', id: 'pr-links-head', label: 'Sources', lead: { title: 'Sources', level: 'h3' },
    actions: [...(readOnly ? [] : [contentAction, { id: 'pr-match', label: 'Link project item', icon: 'link' }]),
      ...(report ? [] : [{ id: 'pr-download', label: 'Download', icon: 'download', menu: true }])],
  });
  return uiList({ label: 'Section sources', head,
    rows: [uiRow({ main: { html: `<span class="meta">${esc(origin)}</span>`, wrap: true } }), ...entries] });
}

function sectionEditor(block, sources, index, count, readOnly) {
  const disabled = readOnly ? ' disabled' : '';
  const heading = formField('Heading', `<input id="pr-heading" value="${esc(block.title)}" placeholder="${esc(presentationBlockTitle({ ...block, title: '' }, sources))}"${disabled}>`);
  let content = '';
  if (block.kind === 'text') {
    content = formField('Text', `<textarea id="pr-text" rows="5"${disabled}>${esc(block.text)}</textarea>`);
  } else if (block.kind === 'html' || hasPresentationContent(block)) {
    content = linkEditor(block, sources, readOnly);
  } else {
    content = formField('Project item', `<select id="pr-source"${disabled}>${sourceOptions((readOnly ? sources : availableSources()).filter(s => s.kind === block.kind), block.sourceKey, block.sourceTitle)}</select>`);
  }
  if (!hasPresentationContent(block) && ['figure', 'table', 'dataset'].includes(block.kind)) {
    content += uiBar({ kind: 'tools', id: 'pr-edit-linked', label: 'Presentation content',
      actions: [...(readOnly || block.kind === 'dataset' ? [] : [{ id: 'pr-edit-output', label: block.kind === 'figure' ? 'Edit figure' : 'Edit table', icon: 'rename' }]),
        { id: 'pr-download', label: 'Download', icon: 'download', menu: true }] });
  }
  const commands = readOnly ? '' : uiBar({ kind: 'foot', id: 'pr-section-foot', label: 'Section order', cls: 'presentation-section-order',
    start: [{ id: 'pr-remove', label: 'Remove section', role: 'destructive' }],
    actions: [{ id: 'pr-up', label: 'Move up', icon: 'arrow-up', disabled: index === 0 },
      { id: 'pr-down', label: 'Move down', icon: 'arrow-down', disabled: index === count - 1 }] });
  // the slide's point, how a table is drawn, and what the presenter says
  const headline = formField('Headline', `<input id="pr-headline" value="${esc(block.headline || '')}" placeholder="Main finding of this slide"${disabled}>`);
  const charts = block.kind === 'table' && hasPresentationContent(block) ? slideChartOptions(block.columns, block.rows) : [];
  const automatic = defaultSlideChart(block.columns || [], charts);
  const showAs = charts.length ? formField('Show as', `<select id="pr-chart"${disabled}>${[['', `Automatic (${automatic?.label || 'Table'})`],
    ...charts.map(c => [c.id, `Chart: ${c.label}`]), ['table', 'Table']].map(([value, label]) => option(value, label, block.chart && charts.some(c => c.id === block.chart) || block.chart === 'table' ? block.chart : '')).join('')}</select>`) : '';
  const notes = formField('Slide notes', `<textarea id="pr-notes" rows="3"${disabled}>${esc(block.speakerNotes || '')}</textarea>`);
  return `<div class="presentation-section-editor"><div class="presentation-section-heading">${heading}</div>${headline}${content}${showAs}${notes}${commands}</div>`;
}

export function renderPresentationSettings(el, ctx) {
  const generation = projectGeneration();
  if (editor.generation !== generation) editor = { generation, selected: null, page: 1 };
  const state = get(), readOnly = viewOnly(), deckId = selectedDeckId(state);
  if (editor.deckId !== deckId) Object.assign(editor, { deckId, selected: null, page: 1, meetingOpen: false, taskPage: 1 });
  const deck = selectedPresentation(state), title = presentationName(deck.title);
  const list = showingPresentationList();
  const newAction = { id: 'pr-new', label: 'New presentation', icon: 'file-plus' };
  const deckTools = uiBar({ kind: 'head', id: 'pr-decks', label: 'Presentations',
    lead: { title: list ? 'Presentations' : title, level: 'h2' },
    actions: list ? (readOnly ? [] : [newAction]) : [
      { id: 'pr-all', label: 'All presentations', icon: 'list', keep: true },
      ...(readOnly ? [] : [{ id: 'pr-add', label: 'Add section', icon: 'plus', menu: true, keep: true },
        uiGroup({ id: 'pr-deck-actions', label: 'Manage presentations', display: 'text',
          items: [{ id: 'pr-rename', label: 'Rename', icon: 'rename' }, newAction] })]),
    ] });
  const sources = list ? [] : presentationSources(state, deck.blocks);
  const titleOf = block => presentationBlockTitle(block, sources);
  const rows = list ? null : editorRows({ id: 'pr-sections', label: 'Presentation sections', items: deck.blocks, key: b => b.id, title: titleOf,
    noun: 'sections', selected: editor.selected, page: editor.selected ? undefined : editor.page,
    columns: [{ head: 'Heading', grow: true, cell: b => `<span data-section-heading>${esc(titleOf(b))}</span><span class="meta presentation-row-source">${esc(sourceSummary(b, sources, titleOf(b)))}</span>` },
      { head: 'Content', cell: b => esc(SECTION_KINDS[b.kind]) }],
    editor: b => sectionEditor(b, sources, deck.blocks.indexOf(b), deck.blocks.length, readOnly),
    empty: emptyState({ title: 'No presentation sections', detail: 'Add text, link a project item, or import an HTML report.', help: true, size: 'inline' }) });
  const listHtml = () => {
    const taskCounts = new Map();
    for (const task of state.todos || []) {
      if (task?.presentationId && !task.done) taskCounts.set(task.presentationId, (taskCounts.get(task.presentationId) || 0) + 1);
    }
    const items = presentationsOf(state).flatMap(item => {
      const saved = presentationOf(state, item.id), meeting = presentationMeeting(state, item.id);
      if (item.id === ORIGINAL_PRESENTATION && !saved.title && !saved.blocks.length && !meeting.presented && !meeting.notes && !taskCounts.has(item.id)) return [];
      const openTasks = taskCounts.get(item.id) || 0;
      return [{ ...item, detail: [plural(saved.blocks.length, 'section'), meetingStatus(meeting), openTasks ? plural(openTasks, 'open follow-up') : ''] }];
    });
    const { items: shown, page, pages } = pageOf(items, editor.listPage || 1);
    // the key results slide (docs/Key_Results.md): made by the app from the analyses each time it opens, so it is listed apart from the saved decks
    const generated = state.survival || state.analysis || Object.keys(state.analyses || {}).length
      ? uiList({ id: 'pr-generated', label: 'Made from the analyses', rows: [uiRow({ attrs: { 'data-pr-key-results': '' },
        main: { html: '<button type="button" class="tk-text presentation-list-title" data-pr-key-results>Key results</button>', detail: ['The confident results as one slide, current with the analyses'] } })] })
      : '';
    return uiList({ id: 'pr-saved', label: 'Saved presentations', head: deckTools, headroom: true,
      rows: shown.map(item => uiRow({
        attrs: { 'data-pr-deck': item.id, 'data-pr-current': item.id === deckId },
        main: { html: `<button type="button" class="tk-text presentation-list-title" data-pr-open="${esc(item.id)}"${item.id === deckId ? ' aria-current="true"' : ''}>${esc(item.title)}</button>`,
          wrap: true, detail: item.detail.map(esc) },
        end: readOnly ? '' : uiRowEnd({ more: { label: `More for ${item.title}`, attrs: { 'data-pr-more': item.id } } }),
      })),
      empty: emptyState({ title: 'No saved presentations', size: 'inline' }) })
      + pager({ id: 'pr-saved-pager', page, pages, total: items.length, label: 'presentations' }) + generated;
  };
  const markup = `<section class="presentation-settings sb-page" aria-label="Presentation settings">
    ${list ? listHtml() : `${deckTools}${meetingHtml(state, deckId, readOnly, editor.meetingOpen, editor.taskPage)}${rows}<input type="file" accept=".html,.htm,text/html" hidden id="pr-report-file">
    <p class="note" id="pr-error" role="alert" hidden></p>`}</section>`;
  const previous = el.querySelector('.presentation-settings');
  if (previous) previous.outerHTML = markup;
  else el.innerHTML = markup;
  const root = el.querySelector('.presentation-settings');
  const $ = selector => root.querySelector(selector);
  const current = () => generation === projectGeneration() && el.contains(root);
  const redraw = focus => {
    if (!current()) return;
    if ($('#pr-meeting')) editor.meetingOpen = $('#pr-meeting').open;
    renderPresentationSettings(el, ctx);
    if (focus) el.querySelector(focus)?.focus({ preventScroll: true });
  };
  const writePresentation = (label, mutate) => {
    if (!current() || viewOnly() || selectedDeckId(get()) !== deckId) return;
    update(s => {
      if (!s.presentation || typeof s.presentation !== 'object' || Array.isArray(s.presentation)) s.presentation = { title: '', blocks: [] };
      mutate(s);
    }, { indexNeutral: true, label });
  };
  if (editor.focusOutput) {
    editor.focusOutput = false;
    $('#pr-edit-output')?.focus({ preventScroll: true });
  }
  const change = (label, mutate) => writePresentation(label, s => {
    const record = presentationRecord(s, deckId);
    if (!record) return;
    if (!Array.isArray(record.blocks)) record.blocks = [];
    mutate(record);
  });
  const rename = async (id, focus) => {
    const before = presentationRecord(get(), id)?.title || '';
    const name = (await ask('Rename presentation', { value: before }))?.trim();
    if (!name || name === before || !current()) return;
    writePresentation('Rename presentation', s => { const saved = presentationRecord(s, id); if (saved) saved.title = name; });
    redraw(focus);
  };
  const openDeck = id => {
    if (readOnly) editor.readOnlyDeck = id;
    else if (id !== deckId) writePresentation('Select presentation', s => { s.presentation.activeId = id; });
    editor.list = false;
    redraw('#pr-all');
    ctx.chrome?.();
  };
  if (list) {
    const keyRow = $('#pr-generated');
    if (keyRow) keyRow.onclick = e => { if (e.target.closest('[data-pr-key-results]')) import('./key-results-dialog.mjs').then(m => m.openKeyResults(ctx)); };
    $('#pr-saved').onclick = e => {
      const row = e.target.closest('[data-pr-deck]');
      if (!row) return;
      const id = row.dataset.prDeck, more = e.target.closest('[data-pr-more]');
      if (!more) { openDeck(id); return; }
      const rowMenu = `[data-pr-more="${CSS.escape(id)}"]`;
      showMenu(more, [
        { label: 'Rename', icon: 'rename', run: () => rename(id, rowMenu) },
        '-',
        { label: 'Delete presentation', danger: true, run: () => removeWithUndo('Deleted presentation', () => {
          writePresentation('Delete presentation', s => removePresentation(s, id));
          redraw();
          (el.querySelector('[data-pr-open][aria-current]') || el.querySelector('[data-pr-open]') || el.querySelector('#pr-new'))
            ?.focus({ preventScroll: true });
          ctx.chrome?.();
        }, () => {
          if (!el.querySelector('.presentation-settings')) return;
          renderPresentationSettings(el, ctx);
          ctx.chrome?.();
        }) },
      ], { align: 'end' });
    };
    wirePager(el, 'pr-saved-pager', page => { editor.listPage = page; redraw(); });
  } else {
    $('#pr-all').onclick = () => {
      editor.list = true;
      redraw();
      const control = el.querySelector(`[data-pr-open="${CSS.escape(deckId)}"]`) || el.querySelector('#pr-new');
      control?.focus({ preventScroll: true });
      ctx.chrome?.();
    };
    wireMeeting(root, { ctx, current, redraw, change, deckId, title, onToggle: open => { editor.meetingOpen = open; } });
    wirePager(el, 'pr-follow-ups-pager', page => { editor.taskPage = page; redraw(); });
  }
  if (!readOnly) $('#pr-new').onclick = async () => {
    const name = (await ask('New presentation', { placeholder: 'Presentation name', confirm: 'Create' }))?.trim();
    if (!name || !current()) return;
    const id = crypto.randomUUID();
    writePresentation('Create presentation', s => {
      if (!Array.isArray(s.presentation.decks)) s.presentation.decks = [];
      s.presentation.decks.push({ id, title: name, blocks: [] });
      s.presentation.activeId = id;
    });
    editor.list = false;
    redraw('#pr-all');
    ctx.chrome?.();
  };
  if (list) return;
  const selectRow = (key, open) => {
    editor.selected = open ? key : null;
    editor.page = rows.page;
    redraw(`[data-edit-row="${CSS.escape(key)}"]`);
  };
  const table = $('#pr-sections');
  table?.addEventListener('click', e => {
    const row = e.target.closest('[data-edit-key]');
    if (!row) return;
    const opener = row.querySelector('[data-edit-row]');
    if (!opener.contains(e.target) &&
      e.target.closest('button,a,input,select,textarea,label,[contenteditable]')) return;
    selectRow(row.dataset.editKey, opener.getAttribute('aria-expanded') !== 'true');
  });
  table?.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const row = e.target.closest('[data-edit-panel],[data-edit-row][aria-expanded="true"]');
    if (!row) return;
    e.preventDefault();
    e.stopPropagation();
    selectRow(row.dataset.editPanel ?? row.dataset.editRow, false);
  });
  wirePager(root, 'pr-sections-pager', page => { editor.selected = null; editor.page = page; redraw(); });
  const selected = deck.blocks.find(b => b.id === editor.selected);
  if ($('#pr-download') && selected) $('#pr-download').onclick = e => {
    const report = text => {
      if (!current()) return;
      const message = $('#pr-error');
      message.textContent = text;
      message.hidden = !text;
    };
    report('');
    const items = presentationDownloadItems(get(), selected, titleOf(selected), report);
    if (items.length) showMenu(e.currentTarget, items, { align: 'end' });
    else report('No download is available for this section.');
  };
  if (readOnly) return;
  $('#pr-rename').onclick = () => rename(deckId, '#pr-rename');

  const append = (kind, source) => {
    if (!current() || selectedDeckId(get()) !== deckId) return;
    const block = makePresentationBlock(kind, source);
    change('Add presentation section', d => { d.blocks.push(block); });
    editor.selected = block.id;
    redraw(kind === 'text' ? '#pr-text' : '[data-edit-open] [data-edit-row]'); ctx.chrome?.();
  };
  const fileInput = $('#pr-report-file');
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') throw new Error('Choose an HTML report.');
      const html = await file.text();
      if (!html.trim()) throw new Error('This report is empty.');
      append('html', { fileName: file.name, html });
    } catch (error) {
      if (!current()) return;
      const message = $('#pr-error'); message.textContent = error.message || 'The report could not be read.'; message.hidden = false;
      fileInput.value = '';
    }
  };
  $('#pr-add').onclick = e => showMenu(e.currentTarget, Object.entries(SECTION_KINDS).map(([kind, label]) => {
    if (kind === 'text') return { label, run: () => append(kind) };
    if (kind === 'html') return { label, run: () => fileInput.click() };
    const choices = availableSources().filter(s => s.kind === kind);
    return { label, disabled: !choices.length, submenu: choices.map(s => ({ label: s.title, run: () => append(kind, s) })) };
  }));

  const id = editor.selected, block = deck.blocks.find(b => b.id === id);
  if (!block) return;
  const edit = (label, mutate) => change(label, d => { const b = d.blocks.find(b => b.id === id); if (b) mutate(b); });
  const updateHeading = () => {
    const currentBlock = selectedPresentation(get()).blocks.find(b => b.id === id);
    if (!currentBlock) return;
    const row = $('[data-edit-open]'), title = titleOf(currentBlock);
    row.querySelector('[data-section-heading]').textContent = title;
    row.querySelector('.presentation-row-source').textContent = sourceSummary(currentBlock, sources, title);
    row.querySelector('[data-edit-row]').setAttribute('aria-label', `Close editor: ${title}`);
  };
  $('#pr-heading').oninput = e => { edit('Edit section heading', b => { b.title = e.target.value; if (b.outputSpec) b.outputSpec.title = b.title; }); updateHeading(); };
  if ($('#pr-text')) $('#pr-text').oninput = e => edit('Edit presentation text', b => { b.text = e.target.value; });
  const keep = (b, key, value) => { if (value) b[key] = value; else delete b[key]; };
  $('#pr-headline').oninput = e => edit('Edit slide headline', b => keep(b, 'headline', e.target.value.trim() ? e.target.value : ''));
  $('#pr-notes').oninput = e => edit('Edit slide notes', b => keep(b, 'speakerNotes', e.target.value.trim() ? e.target.value : ''));
  if ($('#pr-chart')) $('#pr-chart').onchange = e => edit('Choose slide chart', b => keep(b, 'chart', e.target.value));
  if ($('#pr-source')) $('#pr-source').onchange = e => {
    const source = availableSources().find(s => s.key === e.target.value);
    if (!source) return;
    edit('Link presentation item', b => { b.sourceKey = source.key; b.sourceTitle = source.title; delete b.outputSpec; });
    redraw('#pr-source');
  };
  const move = direction => {
    change('Reorder presentation sections', d => {
      const at = d.blocks.findIndex(b => b.id === id), to = at + direction;
      if (at >= 0 && d.blocks[to]) d.blocks.splice(to, 0, d.blocks.splice(at, 1)[0]);
    });
    redraw();
    const command = direction < 0 ? '#pr-up' : '#pr-down', opposite = direction < 0 ? '#pr-down' : '#pr-up';
    (el.querySelector(`${command}:not(:disabled)`) || el.querySelector(opposite))?.focus({ preventScroll: true });
  };
  $('#pr-up').onclick = () => move(-1);
  $('#pr-down').onclick = () => move(1);
  $('#pr-remove').onclick = () => removeWithUndo('Removed presentation section', () => {
    change('Remove presentation section', d => { d.blocks = d.blocks.filter(b => b.id !== id); });
    editor.selected = null; editor.page = rows.page; redraw('#pr-add'); ctx.chrome?.();
  }, () => { if (el.querySelector('.presentation-settings')) { renderPresentationSettings(el, ctx); ctx.chrome?.(); } });

  const showError = text => {
    const error = $('#pr-error');
    error.textContent = text;
    error.hidden = false;
  };
  if ($('#pr-edit-output')) $('#pr-edit-output').onclick = async () => {
    try {
      const { openPresentationEditor } = await import('./outputs.mjs');
      if (!current()) return;
      const keys = [block.sourceKey, ...matchesOf(block).map(match => match.sourceKey)].filter(Boolean);
      const kind = block.kind === 'figure' ? 'chart' : 'table';
      const sourceSpec = keys.map(key => presentationSourceSpec(get(), key))
        .find(spec => spec?.kind === kind && (kind === 'chart' || spec.query?.from !== 'figure-recipe'));
      const back = async saved => {
        editor.focusOutput = true;
        await ctx.go('submissions', { link: false });
        if (saved) ctx.say?.(block.kind === 'figure' ? 'Figure saved to presentation' : 'Table saved to presentation');
      };
      await openPresentationEditor({
        block, sourceSpec, title: titleOf(block), sourceName: sectionSource(block, sources), back,
        sourceKey: keys.find(key => sources.some(source => source.key === key && source.kind === block.kind)),
        replaceImage: readPresentationImage,
        active: current,
        save(changes) {
          if (generation !== projectGeneration() || viewOnly()) return false;
          const record = presentationRecord(get(), deckId);
          if (!record?.blocks?.some(b => b.id === id)) return false;
          update(s => {
            Object.assign(presentationRecord(s, deckId).blocks.find(b => b.id === id), changes);
          }, { indexNeutral: true, label: 'Edit presentation ' + block.kind });
          return true;
        },
      });
      if (current()) ctx.go('outputs', { link: false });
    } catch (error) { if (current()) showError(error.message); }
  };
  if ($('#pr-extract')) $('#pr-extract').onclick = () => {
    const items = presentationReportContent(block.html, matchesOf(block));
    if (!items.length) {
      showError('No figures or tables with a single header row were found.');
      return;
    }
    const sections = items.map(item => ({ ...item, fileName: block.fileName, id: crypto.randomUUID() }));
    change('Extract presentation figures and tables', d => {
      const at = d.blocks.findIndex(b => b.id === id);
      if (at >= 0) d.blocks.splice(at, 1, ...sections);
    });
    editor.selected = sections[0].id;
    redraw('[data-edit-open] [data-edit-row]');
  };
  if (!$('#pr-match')) return;
  const openMatch = async previous => {
    const report = block.kind === 'html', choices = availableSources();
    if (report && parsedReports.get(block)?.html !== block.html) parsedReports.set(block, { html: block.html, entries: presentationHtmlEntries(block.html) });
    const entries = [{ id: '', title: 'Whole report' }, ...(parsedReports.get(block)?.entries || [])];
    const body = (report ? formField('Report item', `<select name="entry">${entries.map(it => option(it.id, it.title, previous?.entryId || '')).join('')}</select>`) : '')
      + formField('Project item', `<select name="source" required>${option('', 'Choose a project item', previous?.sourceKey || '')}${sourceOptions(choices, previous?.sourceKey, previous?.sourceTitle)}</select>`);
    const result = await formDialog({ id: 'presentation-link', title: previous ? 'Edit source link' : 'Link project item', body, confirm: 'Save link',
      ...(previous ? { start: { id: 'remove', label: 'Remove link', danger: true } } : {}) });
    if (!result || !current()) return;
    const same = m => m.entryId === previous?.entryId && m.sourceKey === previous?.sourceKey;
    if (result.act === 'remove') {
      await removeWithUndo('Removed presentation link', () => edit('Remove presentation link', b => { b.matches = matchesOf(b).filter(m => !same(m)); }),
        () => { if (el.querySelector('.presentation-settings')) renderPresentationSettings(el, ctx); });
    } else {
      const source = choices.find(s => s.key === result.source), entry = report ? entries.find(i => i.id === result.entry) : { id: '', title: '' };
      if (!source || !entry) return;
      const match = { entryId: entry.id, label: entry.title, sourceKey: source.key, sourceTitle: source.title };
      edit('Link presentation section to project', b => {
        const matches = [...matchesOf(b)];
        const index = previous ? matches.findIndex(same) : -1;
        if (index >= 0) matches.splice(index, 1);
        if (!matches.some(m => m.entryId === entry.id && m.sourceKey === source.key)) matches.splice(index < 0 ? matches.length : index, 0, match);
        b.matches = matches;
      });
    }
    redraw('#pr-match');
  };
  $('#pr-match').onclick = () => openMatch(null);
  matchesOf(block).forEach((m, i) => { $(`#pr-match-${i}`).onclick = () => openMatch(m); });
}
